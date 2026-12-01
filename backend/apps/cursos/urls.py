from django.urls import path

from .views import (
    ListaCursosView,
    DetalheCursoView
)


app_name = 'cursos'


urlpatterns = [
    path(
        '',
        ListaCursosView.as_view(),
        name='lista'
    ),

    path(
        '<int:id_curso>/',
        DetalheCursoView.as_view(),
        name='detalhe'
    ),
]