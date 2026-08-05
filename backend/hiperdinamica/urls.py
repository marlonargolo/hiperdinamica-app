from django.contrib import admin
from django.urls import path, include
from django.conf import settings
from django.conf.urls.static import static
from rest_framework_simplejwt.views import TokenRefreshView
from apps.users.views import LoginView

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/auth/login/', LoginView.as_view(), name='login'),
    path('api/auth/refresh/', TokenRefreshView.as_view(), name='token_refresh'),
    path('api/users/', include('apps.users.urls')),
    path('api/solicitacoes/', include('apps.solicitacoes.urls')),
    path('api/documentos/', include('apps.documentos.urls')),
] + static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
