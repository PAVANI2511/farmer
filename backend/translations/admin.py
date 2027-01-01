from django.contrib import admin
from .models import TranslationCache, TranslationUsageMetric


@admin.register(TranslationCache)
class TranslationCacheAdmin(admin.ModelAdmin):
    list_display = ('source_language', 'target_language', 'resource_type', 'resource_id', 'field_name', 'model_id', 'updated_at')
    list_filter = ('source_language', 'target_language', 'resource_type', 'model_id')


@admin.register(TranslationUsageMetric)
class TranslationUsageMetricAdmin(admin.ModelAdmin):
    list_display = ('date', 'target_language', 'cache_hits', 'api_calls', 'api_errors', 'characters_translated')
    list_filter = ('date', 'target_language')
