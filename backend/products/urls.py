from django.urls import path
from .views import (
    CategoryListView,
    ConsumerMarketplaceDetailView,
    ConsumerMarketplaceListView,
    FarmerProductDetailView,
    FarmerProductListCreateView,
    FarmerProductStatusView,
    FarmerProductStockView,
    FarmerProductSummaryView,
)

urlpatterns = [
    path('categories/', CategoryListView.as_view(), name='product-categories'),
    path('marketplace/', ConsumerMarketplaceListView.as_view(), name='consumer-marketplace-list'),
    path('marketplace/<int:pk>/', ConsumerMarketplaceDetailView.as_view(), name='consumer-marketplace-detail'),
    path('farmer/summary/', FarmerProductSummaryView.as_view(), name='farmer-product-summary'),
    path('farmer/', FarmerProductListCreateView.as_view(), name='farmer-product-list-create'),
    path('farmer/<int:pk>/', FarmerProductDetailView.as_view(), name='farmer-product-detail'),
    path('farmer/<int:pk>/stock/', FarmerProductStockView.as_view(), name='farmer-product-stock'),
    path('farmer/<int:pk>/status/', FarmerProductStatusView.as_view(), name='farmer-product-status'),
]
