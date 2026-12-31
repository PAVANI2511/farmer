from django.db import migrations

INITIAL_CATEGORIES = [
    ('Fruits', 'fruits', 'Fresh seasonal and orchard fruits directly from growers.', 1),
    ('Vegetables', 'vegetables', 'Farm-fresh leafy greens, root vegetables, and daily produce.', 2),
    ('Grains', 'grains', 'Whole grains, millets, wheat, maize, and cereals.', 3),
    ('Pulses', 'pulses', 'Protein-rich lentils, dals, chickpeas, and beans.', 4),
    ('Rice', 'rice', 'Traditional, aromatic, brown, and regional rice varieties.', 5),
    ('Spices', 'spices', 'Fresh and dried whole spices, herbs, and condiments.', 6),
    ('Dairy', 'dairy', 'Farm-fresh milk, ghee, paneer, curd, and dairy items.', 7),
    ('Organic Products', 'organic-products', 'Certified organic and chemical-free farm produce.', 8),
    ('Other Agricultural Products', 'other-agricultural-products', 'Honey, oils, nuts, seeds, and other farm goods.', 9),
]


def seed_categories(apps, schema_editor):
    Category = apps.get_model('products', 'Category')
    for name, slug, description, order in INITIAL_CATEGORIES:
        Category.objects.get_or_create(
            slug=slug,
            defaults={
                'name': name,
                'description': description,
                'is_active': True,
                'display_order': order,
            },
        )


def unseed_categories(apps, schema_editor):
    # Safe reverse: only remove seeded categories that have no associated products
    Category = apps.get_model('products', 'Category')
    slugs = [slug for _, slug, _, _ in INITIAL_CATEGORIES]
    Category.objects.filter(slug__in=slugs, products__isnull=True).delete()


class Migration(migrations.Migration):

    dependencies = [
        ('products', '0001_initial'),
    ]

    operations = [
        migrations.RunPython(seed_categories, reverse_code=unseed_categories),
    ]
