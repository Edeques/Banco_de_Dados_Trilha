from django.core.exceptions import ValidationError
from django.test import TestCase

from apps.cursos.models import Curso
from apps.matrizes.models import Matriz

from .models import Aluno, Coordenador, Usuario
from .servicos import obter_papel


class PapelUsuarioTest(TestCase):
    def test_consulta_unica_valida_os_dois_vinculos_sem_reutilizar_papel_antigo(self):
        curso = Curso.objects.create(codigo='PAPEL', nome='Curso')
        matriz = Matriz.objects.create(id_curso=curso, titulo='Matriz', ano=2026)
        usuario = Usuario.objects.create_user('papel@example.invalid', 'Teste', id_curso=curso)
        with self.assertNumQueries(1), self.assertRaises(ValidationError):
            obter_papel(usuario)

        aluno = Aluno.objects.create(id_usuario=usuario, id_matriz_ativa=matriz)
        with self.assertNumQueries(1):
            self.assertEqual(obter_papel(usuario), 'ALUNO')

        Coordenador.objects.create(id_usuario=usuario)
        with self.assertNumQueries(1), self.assertRaises(ValidationError):
            obter_papel(usuario)

        aluno.delete()
        with self.assertNumQueries(1):
            self.assertEqual(obter_papel(usuario), 'COORDENADOR')
