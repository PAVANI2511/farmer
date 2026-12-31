import os
import uuid


def product_image_upload_path(instance, filename):
    """
    Generate a safe UUID-based storage path for product images.
    Never trusts user-supplied filenames or exposes filesystem paths.
    """
    ext = os.path.splitext(filename or '')[1].lower()
    if ext not in {'.jpg', '.jpeg', '.png', '.webp'}:
        ext = '.jpg'
    return f'product_images/{uuid.uuid4().hex}{ext}'


def delete_product_image_file(field_file):
    """Safely remove an old product image file from storage without failing if absent."""
    if not field_file or not field_file.name:
        return
    try:
        storage = field_file.storage
        name = field_file.name
        if storage.exists(name):
            storage.delete(name)
    except OSError:
        pass
