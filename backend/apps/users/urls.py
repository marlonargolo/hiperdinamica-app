from django.urls import path
from .views import RegisterView, ProfileView, FCMTokenView

urlpatterns = [
    path('register/', RegisterView.as_view(), name='register'),
    path('profile/', ProfileView.as_view(), name='profile'),
    path('fcm-token/', FCMTokenView.as_view(), name='fcm-token'),
]
