from django.shortcuts import get_object_or_404

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import AllowAny

from apps.usuarios.permissoes import UsuarioTrilhaAutenticado

from .models import Curso
from .serializers import CursoSerializer


class ListaCursosView(APIView):

    permission_classes = [AllowAny]

    def get(self, request):
        cursos = Curso.objects.order_by('nome', 'id_curso')

        serializador = CursoSerializer(
            cursos,
            many=True
        )

        return Response({
            'resultados': serializador.data
        })


class DetalheCursoView(APIView):

    permission_classes = [UsuarioTrilhaAutenticado]

    def get(self, request, id_curso):
        cursos = Curso.objects.filter(
            pk=request.user.id_curso_id
        )

        curso = get_object_or_404(
            cursos,
            pk=id_curso
        )

        serializador = CursoSerializer(curso)

        return Response(serializador.data)