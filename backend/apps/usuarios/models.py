from django.db import models
from django.db.models.functions import Lower
from django.contrib.auth.models import AbstractBaseUser, BaseUserManager


class UsuarioManager(BaseUserManager):

    @classmethod
    def normalize_email(cls, email):
        return super().normalize_email(email).strip().lower()

    def get_by_natural_key(self, email):
        return self.get(
            email__iexact=self.normalize_email(email)
        )

    def create_user(self, email, nome, password=None, **extra_fields):
        email = self.normalize_email(email)

        if not email:
            raise ValueError('O e-mail é obrigatório.')

        usuario = self.model(
            email=email,
            nome=nome,
            **extra_fields
        )

        usuario.set_password(password)
        usuario.save(using=self._db)

        return usuario


class Usuario(AbstractBaseUser):
    id_usuario = models.AutoField(primary_key=True, db_column='id_usuario')
    nome = models.CharField(max_length=255)
    email = models.EmailField(unique=True)  # E-mail normalizado único
    password = models.CharField(max_length=255, db_column='senha_hash')
    id_curso = models.ForeignKey('cursos.Curso', on_delete=models.PROTECT, db_column='id_curso')
    ativo = models.BooleanField(default=True)
    criado_em = models.DateTimeField(auto_now_add=True)
    last_login = None

    USERNAME_FIELD = 'email'
    REQUIRED_FIELDS = ['nome']

    objects = UsuarioManager()

    @property
    def is_active(self):
        return self.ativo

    class Meta:
        db_table = 'usuario'

        constraints = [
            models.UniqueConstraint(
                Lower('email'),
                name='uq_usuario_email_normalizado'
            )
        ]


class Aluno(models.Model):
    id_usuario = models.OneToOneField(
        'usuarios.Usuario',
        primary_key=True,
        on_delete=models.CASCADE,
        db_column='id_usuario'
    )
    id_matriz_ativa = models.ForeignKey(
        'matrizes.Matriz',
        on_delete=models.PROTECT,
        db_column='id_matriz_ativa'
    )

    class Meta:
        db_table = 'aluno'


class Coordenador(models.Model):
    id_usuario = models.OneToOneField(
        'usuarios.Usuario',
        primary_key=True,
        on_delete=models.CASCADE,
        db_column='id_usuario'
    )

    class Meta:
        db_table = 'coordenador'