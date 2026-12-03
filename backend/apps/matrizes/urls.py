from django.urls import path

from . import views_gestao
from .views import (
    ListaMatrizesView,
    ListaDisciplinasMatrizView
)


app_name = 'matrizes'


urlpatterns = [
    path('gestao/', views_gestao.GestaoMatrizesView.as_view(), name='gestao'),
    path('gestao/catalogo/', views_gestao.ConsultaCodigoDisciplinaView.as_view(), name='gestao-catalogo'),
    path('gestao/<int:id_matriz>/', views_gestao.GestaoMatrizView.as_view(), name='gestao-detalhe'),
    path(
        'gestao/<int:id_matriz>/vigencia/',
        views_gestao.SituacaoMatrizView.as_view(situacao='VIGENTE'),
        name='gestao-vigencia',
    ),
    path(
        'gestao/<int:id_matriz>/arquivamento/',
        views_gestao.SituacaoMatrizView.as_view(situacao='ARQUIVADA'),
        name='gestao-arquivamento',
    ),
    path(
        'gestao/<int:id_matriz>/disciplinas/',
        views_gestao.GestaoDisciplinasView.as_view(),
        name='gestao-disciplinas',
    ),
    path(
        'gestao/<int:id_matriz>/disciplinas/<int:id_item>/',
        views_gestao.GestaoDisciplinaView.as_view(),
        name='gestao-disciplina',
    ),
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
