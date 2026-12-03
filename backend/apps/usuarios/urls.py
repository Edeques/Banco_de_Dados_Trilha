from django.urls import path

from .views import (
    CadastroAlunoView,
    LoginView,
    MatrizAtivaView,
    RenovacaoTokenView,
    PerfilUsuarioView
)


app_name = 'usuarios'


urlpatterns = [
    path('me/matriz-ativa/', MatrizAtivaView.as_view(), name='matriz_ativa'),
    path(
        'auth/cadastro/',
        CadastroAlunoView.as_view(),
        name='cadastro'
    ),

    path(
        'auth/login/',
        LoginView.as_view(),
        name='login'
    ),

    path(
        'auth/refresh/',
        RenovacaoTokenView.as_view(),
        name='refresh'
    ),

    path(
        'me/',
        PerfilUsuarioView.as_view(),
        name='perfil'
    ),
]
