from django.urls import path

from .views import (
    ListaPlanejamentosView,
    DetalhePlanejamentoView,
    CriacaoSemestreView,
    DetalheSemestreView,
    ListaItensPlanejamentoView,
    DetalheItemPlanejamentoView,
    ReordenacaoItensSemestreView
)


app_name = 'planejamentos'


urlpatterns = [
    path(
        '',
        ListaPlanejamentosView.as_view(),
        name='lista'
    ),

    path(
        '<int:id_planejamento>/',
        DetalhePlanejamentoView.as_view(),
        name='detalhe'
    ),

    path(
        '<int:id_planejamento>/semestres/',
        CriacaoSemestreView.as_view(),
        name='criar_semestre'
    ),

    path(
        '<int:id_planejamento>/semestres/'
        '<int:id_semestre_planejamento>/',
        DetalheSemestreView.as_view(),
        name='detalhe_semestre'
    ),

    path(
        '<int:id_planejamento>/disciplinas/',
        ListaItensPlanejamentoView.as_view(),
        name='lista_disciplinas'
    ),

    path(
        '<int:id_planejamento>/disciplinas/'
        '<int:id_item_planejamento>/',
        DetalheItemPlanejamentoView.as_view(),
        name='detalhe_disciplina'
    ),

    path(
        '<int:id_planejamento>/semestres/'
        '<int:id_semestre_planejamento>/ordenacao/',
        ReordenacaoItensSemestreView.as_view(),
        name='reordenacao-itens-semestre'
    ),
]