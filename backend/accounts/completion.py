from .models import ConsumerProfile, FarmerProfile, UserProfile


def _is_filled(value):
    if value is None:
        return False
    if isinstance(value, str):
        return bool(value.strip())
    return True


def get_or_create_role_profile(user):
    """
    Safely return the role-specific profile for existing or newly registered users,
    creating an empty record if one does not yet exist.
    """
    profile = getattr(user, 'profile', None)
    if profile is None:
        return None

    if profile.role == UserProfile.Role.FARMER:
        farmer_profile, _ = FarmerProfile.objects.get_or_create(user=user)
        return farmer_profile

    if profile.role == UserProfile.Role.CONSUMER:
        consumer_profile, _ = ConsumerProfile.objects.get_or_create(user=user)
        return consumer_profile

    return None


def calculate_profile_completion(user):
    """
    Calculate dynamic profile completion percentage strictly on the backend.

    Formula: round((completed_required_fields / total_required_fields) * 100)
    Optional fields (profile_photo, farm_description, landmark, mandal_taluk for
    consumers, preferred_categories, organic_preference, country) never block 100%.

    Farmer required fields (16):
      Personal (4): full_name, email, mobile_number, preferred_language
      Farm Info (7): farm_name, farmer_type, farm_size, farm_size_unit,
                     farming_experience_years, primary_crops, farming_method
      Farm Location (5): village, mandal_taluk, district, state, pin_code

    Consumer required fields (10):
      Personal (4): full_name, email, mobile_number, preferred_language
      Delivery Address (6): house_number, street_area, village_city,
                            district, state, pin_code
    """
    profile = getattr(user, 'profile', None)
    if profile is None:
        return {
            'percentage': 0,
            'completed_count': 0,
            'total_required': 0,
            'is_complete': False,
            'missing_fields': [],
        }

    checks = [
        ('full_name', 'Full name', profile.full_name),
        ('email', 'Email address', user.email),
        ('mobile_number', 'Mobile number', profile.mobile_number),
        ('preferred_language', 'Preferred language', profile.preferred_language),
    ]

    if profile.role == UserProfile.Role.FARMER:
        farm = get_or_create_role_profile(user)
        checks.extend([
            ('farm_name', 'Farm name', farm.farm_name),
            ('farmer_type', 'Farmer type', farm.farmer_type),
            ('farm_size', 'Farm size', farm.farm_size),
            ('farm_size_unit', 'Farm size unit', farm.farm_size_unit),
            ('farming_experience_years', 'Farming experience (years)', farm.farming_experience_years),
            ('primary_crops', 'Primary crops', farm.primary_crops),
            ('farming_method', 'Farming method', farm.farming_method),
            ('village', 'Village', farm.village),
            ('mandal_taluk', 'Mandal / Taluk', farm.mandal_taluk),
            ('district', 'District', farm.district),
            ('state', 'State', farm.state),
            ('pin_code', 'PIN code', farm.pin_code),
        ])
    elif profile.role == UserProfile.Role.CONSUMER:
        consumer = get_or_create_role_profile(user)
        checks.extend([
            ('house_number', 'House number / Building', consumer.house_number),
            ('street_area', 'Street / Area', consumer.street_area),
            ('village_city', 'Village / City', consumer.village_city),
            ('district', 'District', consumer.district),
            ('state', 'State', consumer.state),
            ('pin_code', 'PIN code', consumer.pin_code),
        ])

    missing_fields = [
        {'field': key, 'label': label}
        for key, label, val in checks
        if not _is_filled(val)
    ]
    total = len(checks)
    completed = total - len(missing_fields)
    percentage = 100 if len(missing_fields) == 0 and total > 0 else round((completed / total) * 100) if total > 0 else 0

    return {
        'percentage': percentage,
        'completed_count': completed,
        'total_required': total,
        'is_complete': len(missing_fields) == 0 and total > 0,
        'missing_fields': missing_fields,
    }
