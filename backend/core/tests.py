from unittest.mock import MagicMock, patch
from django.db import OperationalError
from django.test import SimpleTestCase


class HealthCheckTests(SimpleTestCase):
    """
    Unit tests for /api/health/ and CORS headers.
    Uses SimpleTestCase with mocked database cursors so tests run cleanly
    even before a local PostgreSQL instance is installed.
    """

    def test_health_check_returns_connected_when_db_succeeds(self):
        mock_cursor = MagicMock()
        mock_cursor.fetchone.return_value = (1,)
        mock_cm = MagicMock()
        mock_cm.__enter__.return_value = mock_cursor
        mock_cm.__exit__.return_value = False

        mock_connection = MagicMock()
        mock_connection.cursor.return_value = mock_cm

        with patch('core.views.connection', mock_connection):
            response = self.client.get(
                '/api/health/',
                HTTP_ORIGIN='http://localhost:5173',
            )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.json(),
            {
                'status': 'success',
                'message': 'Farmer Marketplace API is running',
                'database': 'connected',
            },
        )
        self.assertEqual(
            response.headers.get('Access-Control-Allow-Origin'),
            'http://localhost:5173',
        )

    def test_health_check_returns_503_when_db_fails(self):
        mock_connection = MagicMock()
        mock_connection.cursor.side_effect = OperationalError('connection refused')

        with patch('core.views.connection', mock_connection):
            response = self.client.get(
                '/api/health/',
                HTTP_ORIGIN='http://localhost:5173',
            )

        self.assertEqual(response.status_code, 503)
        self.assertEqual(
            response.json(),
            {
                'status': 'error',
                'message': 'Farmer Marketplace API is running, but database connection failed',
                'database': 'disconnected',
            },
        )
        self.assertEqual(
            response.headers.get('Access-Control-Allow-Origin'),
            'http://localhost:5173',
        )

    def test_cors_header_omitted_for_disallowed_origin(self):
        mock_connection = MagicMock()
        mock_connection.cursor.side_effect = OperationalError('connection refused')

        with patch('core.views.connection', mock_connection):
            response = self.client.get(
                '/api/health/',
                HTTP_ORIGIN='http://malicious.example.com',
            )

        self.assertIsNone(response.headers.get('Access-Control-Allow-Origin'))
