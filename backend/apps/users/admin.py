from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from .models import User

@admin.register(User)
class UserAdmin(BaseUserAdmin):
    list_display = ['email', 'nome', 'tipo', 'is_active', 'data_cadastro']
    list_filter = ['tipo', 'is_active']
    search_fields = ['email', 'nome']
    ordering = ['-data_cadastro']
    fieldsets = (
        (None, {'fields': ('email', 'password')}),
        ('Informações', {'fields': ('nome', 'telefone', 'cpf_cnpj', 'tipo')}),
        ('Permissões', {'fields': ('is_active', 'is_staff', 'is_superuser')}),
    )
    add_fieldsets = (
        (None, {'fields': ('email', 'nome', 'tipo', 'password1', 'password2')}),
    )
