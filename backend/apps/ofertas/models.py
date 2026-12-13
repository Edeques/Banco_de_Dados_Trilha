from django.db import models
from django.db.models import Q, F, UniqueConstraint, CheckConstraint


STATUS_OCUPAM_PERIODO = ('AGENDADA', 'PUBLICADA')
SITUACOES_OFERTA = [
    ('RASCUNHO', 'Rascunho'),
    ('AGENDADA', 'Agendada'),
    ('PUBLICADA', 'Publicada'),
    ('ENCERRADA', 'Encerrada'),
    ('CANCELADA', 'Cancelada'),
]


class Oferta(models.Model):
    STATUS_CHOICES = SITUACOES_OFERTA
    id_oferta = models.AutoField(primary_key=True, db_column='id_oferta')
    id_curso = models.ForeignKey('cursos.Curso', on_delete=models.PROTECT, db_column='id_curso')
    id_criador = models.ForeignKey('usuarios.Coordenador', on_delete=models.PROTECT, db_column='id_criador')
    semestre_letivo = models.CharField(max_length=50)
    data_publicacao = models.DateTimeField(null=True, blank=True)
    data_encerramento = models.DateTimeField(null=True, blank=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='RASCUNHO')
    cancelada_antes_do_inicio = models.BooleanField(default=False, db_default=False)
    criada_em = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'oferta'
        constraints = [
            CheckConstraint(
                condition=Q(status__in=tuple(estado for estado, _ in SITUACOES_OFERTA)),
                name='oferta_status_check',
            ),
            UniqueConstraint(
                fields=['id_curso'],
                condition=Q(status__in=STATUS_OCUPAM_PERIODO),
                name='uq_oferta_agendada_publicada_curso'
            )
        ]


class ItemOferta(models.Model):
    id_item_oferta = models.AutoField(primary_key=True, db_column='id_item_oferta')
    id_oferta = models.ForeignKey('ofertas.Oferta', on_delete=models.CASCADE, db_column='id_oferta')
    id_disciplina = models.ForeignKey('disciplinas.Disciplina', on_delete=models.PROTECT, db_column='id_disciplina')

    class Meta:
        db_table = 'item_oferta'
        constraints = [
            UniqueConstraint(fields=['id_oferta', 'id_disciplina'], name='uq_item_oferta')
        ]


class Encontro(models.Model):
    id_encontro = models.AutoField(primary_key=True, db_column='id_encontro')
    id_item_oferta = models.ForeignKey('ofertas.ItemOferta', on_delete=models.CASCADE, db_column='id_item_oferta')
    dia_semana = models.IntegerField()
    horario_inicio = models.TimeField()
    horario_fim = models.TimeField()

    class Meta:
        db_table = 'encontro'
        constraints = [
            CheckConstraint(condition=Q(dia_semana__gte=1) & Q(dia_semana__lte=7), name='chk_dia_semana'),
            CheckConstraint(condition=Q(horario_fim__gt=F('horario_inicio')), name='chk_horario_fim'),
        ]
