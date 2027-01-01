import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services/negotiationService';
import {
  fetchOrderNotifications,
  markAllOrderNotificationsRead,
  markOrderNotificationRead,
} from '../services/orderService';

function formatLocalizedBody(notif, t, language) {
  if (language === 'en-IN') return notif.message;
  const bodyKey = `notif.body.${notif.event_type}`;
  const raw = String(notif.message || '');
  const orderMatch = raw.match(/FM-\d{8}-[A-Z0-9]+/);
  const priceMatch = raw.match(/₹[\d,.]+/);
  const detailParts = [];
  if (priceMatch) detailParts.push(priceMatch[0]);
  const detail = detailParts.length > 0 ? ` (${detailParts.join(', ')})` : '';
  const localized = t(bodyKey, { order: orderMatch ? orderMatch[0] : '', detail });
  // If key is missing in dictionary and fell back to raw key, preserve original English message
  if (!localized || localized === bodyKey) return notif.message;
  return localized;
}

export default function NotificationBell() {
  const { user, isAuthenticated } = useAuth();
  const { t, language } = useLanguage();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const wrapRef = useRef(null);

  const load = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    try {
      const [negRes, ordRes] = await Promise.all([
        fetchNotifications().catch(() => ({ unread_count: 0, notifications: [] })),
        fetchOrderNotifications().catch(() => ({ unread_count: 0, notifications: [] })),
      ]);

      const merged = [
        ...(negRes.notifications || []).map((n) => ({ ...n, _kind: 'negotiation', _key: `neg-${n.id}` })),
        ...(ordRes.notifications || []).map((n) => ({ ...n, _kind: 'order', _key: `ord-${n.id}` })),
      ].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

      setUnreadCount((negRes.unread_count || 0) + (ordRes.unread_count || 0));
      setItems(merged);
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  if (!isAuthenticated) return null;

  const isFarmer = user?.role === 'FARMER';

  const handleToggle = () => {
    const next = !open;
    setOpen(next);
    if (next) load();
  };

  const handleItemClick = async (notif) => {
    if (!notif.is_read) {
      try {
        if (notif._kind === 'order') {
          await markOrderNotificationRead(notif.id);
        } else {
          await markNotificationRead(notif.id);
        }
        setUnreadCount((prev) => Math.max(0, prev - 1));
        setItems((prev) =>
          prev.map((n) => (n._key === notif._key ? { ...n, is_read: true } : n))
        );
      } catch {
        // Navigate regardless
      }
    }
    setOpen(false);
    if (notif._kind === 'order') {
      navigate(`${isFarmer ? '/farmer/orders' : '/consumer/orders'}/${notif.order}`);
    } else {
      navigate(`${isFarmer ? '/farmer/negotiations' : '/consumer/negotiations'}/${notif.negotiation}`);
    }
  };

  const handleMarkAll = async () => {
    try {
      await Promise.all([
        markAllNotificationsRead().catch(() => null),
        markAllOrderNotificationsRead().catch(() => null),
      ]);
      setUnreadCount(0);
      setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
    } catch {
      // Non-blocking
    }
  };

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={handleToggle}
        aria-label={`${t('notif.title')}${unreadCount > 0 ? ` (${unreadCount})` : ''}`}
        aria-expanded={open}
        className="btn-secondary relative px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-farm-500 sm:px-2.5 sm:py-2"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -end-1.5 -top-1.5 flex h-4.5 min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white shadow-xs">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="region"
          aria-label={t('notif.title')}
          className="surface-card fixed start-3 end-3 top-16 z-40 max-h-[70vh] overflow-y-auto p-3 shadow-xl sm:absolute sm:start-auto sm:end-0 sm:top-full sm:mt-2 sm:w-80"
        >
          <div className="flex items-center justify-between border-b border-stone-100 pb-2">
            <p className="text-sm font-semibold text-stone-900">
              {t('notif.title')} {unreadCount > 0 && `(${unreadCount})`}
            </p>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAll}
                className="inline-flex items-center gap-1 text-xs font-semibold text-farm-700 hover:underline focus:outline-none focus:ring-2 focus:ring-farm-500"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                {t('notif.markAllRead')}
              </button>
            )}
          </div>

          {loading && items.length === 0 ? (
            <p className="py-6 text-center text-xs text-stone-500">{t('common.loading')}</p>
          ) : items.length === 0 ? (
            <p className="py-6 text-center text-xs text-stone-500">
              {t('notif.empty')}
            </p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {items.slice(0, 15).map((notif) => (
                <li key={notif._key}>
                  <button
                    type="button"
                    onClick={() => handleItemClick(notif)}
                    className={`w-full rounded-xl p-2.5 text-start transition focus:outline-none focus:ring-2 focus:ring-inset focus:ring-farm-500 ${
                      notif.is_read
                        ? 'bg-white hover:bg-stone-50'
                        : 'bg-farm-50/90 hover:bg-farm-100/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-xs font-semibold text-stone-900">
                        {t(`notif.${notif.event_type}`, notif.title)}
                      </p>
                      {!notif.is_read && (
                        <span className="h-2 w-2 shrink-0 rounded-full bg-farm-600" />
                      )}
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-stone-600">
                      {formatLocalizedBody(notif, t, language)}
                    </p>
                    <p className="mt-1 text-[10px] text-stone-400">
                      {notif._kind === 'order' ? `${t('notif.order')} · ` : `${t('notif.negotiation')} · `}
                      {new Date(notif.created_at).toLocaleString()}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
