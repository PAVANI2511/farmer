from django.db import DatabaseError, OperationalError, connection
from rest_framework import status
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response


@api_view(['GET'])
@authentication_classes([])
@permission_classes([AllowAny])
def health_check(request):
    """
    Verify that the Django API is running and test live PostgreSQL connectivity.
    Executes a lightweight `SELECT 1` query rather than returning a static status.
    """
    try:
        with connection.cursor() as cursor:
            cursor.execute('SELECT 1')
            cursor.fetchone()
    except (OperationalError, DatabaseError):
        return Response(
            {
                'status': 'error',
                'message': 'Farmer Marketplace API is running, but database connection failed',
                'database': 'disconnected',
            },
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    return Response(
        {
            'status': 'success',
            'message': 'Farmer Marketplace API is running',
            'database': 'connected',
        },
        status=status.HTTP_200_OK,
    )
