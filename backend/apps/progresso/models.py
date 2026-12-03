from django.db import models
from django.db.models import UniqueConstraint


class Situacao(models.TextChoices):
    CURSADA = 'CURSADA', 'Cursada'
    CURSANDO = 'CURSANDO', 'Cursando'
    A_CURSAR = 'A_CURSAR', 'A cursar'


class Progresso(models.Model):
    id_progresso = models.AutoField(primary_key=True, db_column='id_progresso')
    id_aluno = models.ForeignKey('usuarios.Aluno', on_delete=models.CASCADE, db_column='id_aluno')
    id_item_matriz = models.ForeignKey('matrizes.MatrizDisciplina', on_delete=models.PROTECT, db_column='id_item_matriz')
    situacao = models.CharField(max_length=50, choices=Situacao.choices)
    atualizado_em = models.DateTimeField(auto_now=True)
    optativa_selecionada = models.BooleanField(default=False)

    class Meta:
        db_table = 'progresso'
        constraints = [
            UniqueConstraint(fields=['id_aluno', 'id_item_matriz'], name='uq_progresso'),
            models.CheckConstraint(
                condition=models.Q(situacao__in=Situacao.values),
                name='chk_progresso_situacao',
            ),
        ]
