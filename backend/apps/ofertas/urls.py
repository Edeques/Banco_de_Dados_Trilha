from django.urls import path
from . import views

app_name = 'ofertas'
urlpatterns = [
    path('', views.OfertasView.as_view(), name='lista'),
    path('catalogo/', views.CatalogoOfertaView.as_view(), name='catalogo'),
    path('<int:id_oferta>/', views.OfertaView.as_view(), name='detalhe'),
    path('<int:id_oferta>/publicacao/', views.SituacaoOfertaView.as_view(acao='publicacao'), name='publicacao'),
    path('<int:id_oferta>/cancelamento/', views.SituacaoOfertaView.as_view(acao='cancelamento'), name='cancelamento'),
    path('<int:id_oferta>/disciplinas/', views.DisciplinasOfertaView.as_view(), name='disciplinas'),
    path('<int:id_oferta>/disciplinas/<int:id_item_oferta>/', views.DisciplinaOfertaView.as_view(), name='disciplina'),
    path('<int:id_oferta>/disciplinas/<int:id_item_oferta>/encontros/', views.EncontrosOfertaView.as_view(), name='encontros'),
    path('<int:id_oferta>/disciplinas/<int:id_item_oferta>/encontros/<int:id_encontro>/', views.EncontroOfertaView.as_view(), name='encontro'),
]
