from django.contrib import admin
from django.urls import path, include


urlpatterns = [
    path('api/v1/ofertas/', include('apps.ofertas.urls')),
    path('api/v1/me/progresso/', include('apps.progresso.urls')),
    path(
        'admin/',
        admin.site.urls
    ),

    path(
        'api/v1/cursos/',
        include('apps.cursos.urls')
    ),

    path(
        'api/v1/matrizes/',
        include('apps.matrizes.urls')
    ),

    path(
        'api/v1/',
        include('apps.usuarios.urls')
    ),

    path(
        'api/v1/me/planejamentos/',
        include('apps.planejamentos.urls')
    ),
]
