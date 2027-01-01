from rest_framework import serializers

from .constants import normalize_to_sarvam_code


class TranslateRequestSerializer(serializers.Serializer):
    text = serializers.CharField(
        max_length=5000,
        trim_whitespace=True,
        allow_blank=False,
        error_messages={
            'required': 'Text to translate is required.',
            'blank': 'Text to translate cannot be empty.',
            'max_length': 'Text cannot exceed 5000 characters.',
        },
    )
    source_language = serializers.CharField(max_length=12)
    target_language = serializers.CharField(max_length=12)

    def validate_source_language(self, value):
        code = normalize_to_sarvam_code(value)
        if not code:
            raise serializers.ValidationError('Unsupported source language code.')
        return code

    def validate_target_language(self, value):
        code = normalize_to_sarvam_code(value)
        if not code:
            raise serializers.ValidationError('Unsupported target language code.')
        return code


class TargetLanguageSerializer(serializers.Serializer):
    target_language = serializers.CharField(max_length=12)

    def validate_target_language(self, value):
        code = normalize_to_sarvam_code(value)
        if not code:
            raise serializers.ValidationError('Unsupported target language code.')
        return code


class LanguagePreferenceUpdateSerializer(serializers.Serializer):
    preferred_language = serializers.CharField(max_length=12)

    def validate_preferred_language(self, value):
        code = normalize_to_sarvam_code(value)
        if not code:
            raise serializers.ValidationError('Unsupported language code.')
        return code
