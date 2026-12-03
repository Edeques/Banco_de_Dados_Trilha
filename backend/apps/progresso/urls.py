from django.urls import path

from .views import EdicaoProgressoView, ProgressoView, SelecaoOptativaView


app_name = 'progresso'

urlpatterns = [
    path('', ProgressoView.as_view(), name='consultar'),
    path('disciplinas/<int:id_item_matriz>/', EdicaoProgressoView.as_view(), name='situacao'),
    path('optativas/<int:id_item_matriz>/', SelecaoOptativaView.as_view(), name='optativa'),
]
