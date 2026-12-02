from django.urls import path

from .views import (
    ListaMatrizesView,
    ListaDisciplinasMatrizView
)


app_name = 'matrizes'


urlpatterns = [
    path(
        '',
        ListaMatrizesView.as_view(),
        name='lista'
    ),

    path(
        '<int:id_matriz>/disciplinas/',
        ListaDisciplinasMatrizView.as_view(),
        name='lista-disciplinas-matriz'
    ),
]