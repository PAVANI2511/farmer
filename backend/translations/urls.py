from django.urls import path
from .views import (
    LanguagePreferenceView,
    SupportedLanguagesView,
    TranslateNegotiationView,
    TranslateOrderView,
    TranslateProductView,
    TranslateTextView,
)

urlpatterns = [
    path('languages/', SupportedLanguagesView.as_view(), name='translation-languages'),
    path('preferences/', LanguagePreferenceView.as_view(), name='translation-preferences'),
    path('translate/', TranslateTextView.as_view(), name='translation-translate'),
    path('products/<int:pk>/', TranslateProductView.as_view(), name='translation-product'),
    path('negotiations/<int:pk>/', TranslateNegotiationView.as_view(), name='translation-negotiation'),
    path('orders/<int:pk>/', TranslateOrderView.as_view(), name='translation-order'),
]
