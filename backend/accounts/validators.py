import os
import re
from io import BytesIO

from django.core.exceptions import ValidationError
from django.core.validators import RegexValidator
from PIL import Image, UnidentifiedImageError

INDIAN_MOBILE_REGEX = re.compile(r'^[6-9]\d{9}$')
INDIAN_PIN_REGEX = re.compile(r'^\d{6}$')

indian_mobile_validator = RegexValidator(
    regex=r'^[6-9]\d{9}$',
    message='Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.',
)

indian_pin_validator = RegexValidator(
    regex=r'^\d{6}$',
    message='PIN code must contain exactly 6 digits.',
)

MAX_PROFILE_PHOTO_BYTES = 5 * 1024 * 1024  # 5 MB
ALLOWED_IMAGE_EXTENSIONS = {'.jpg', '.jpeg', '.png', '.webp'}
ALLOWED_IMAGE_FORMATS = {
    'JPEG': '.jpg',
    'PNG': '.png',
    'WEBP': '.webp',
}


def validate_and_inspect_profile_photo(uploaded_file):
    """
    Validate file size, extension, and actual image content using Pillow.
    Returns the canonical safe file extension ('.jpg', '.png', or '.webp').
    """
    if not uploaded_file:
        raise ValidationError('Please select an image file to upload.')

    if uploaded_file.size > MAX_PROFILE_PHOTO_BYTES:
        raise ValidationError('Profile picture must not exceed 5 MB.')

    ext = os.path.splitext(uploaded_file.name or '')[1].lower()
    if ext not in ALLOWED_IMAGE_EXTENSIONS:
        raise ValidationError('Only JPG, JPEG, PNG, and WebP images are allowed.')

    # Read bytes once and validate actual image structure (not just extension)
    uploaded_file.seek(0)
    raw_bytes = uploaded_file.read()
    uploaded_file.seek(0)

    if not raw_bytes:
        raise ValidationError('The uploaded image file is empty.')

    try:
        with Image.open(BytesIO(raw_bytes)) as img:
            img_format = (img.format or '').upper()
            img.verify()

        if img_format not in ALLOWED_IMAGE_FORMATS:
            raise ValidationError('Only valid JPG, JPEG, PNG, and WebP images are allowed.')

        # Re-open and decode pixel data to catch truncated or corrupted files
        with Image.open(BytesIO(raw_bytes)) as img:
            img.load()
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError):
        raise ValidationError('Invalid or corrupted image file. Please upload a valid photo.')

    return ALLOWED_IMAGE_FORMATS[img_format]
