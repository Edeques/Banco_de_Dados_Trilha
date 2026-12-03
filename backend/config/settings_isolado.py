"""Verificações locais sem .env e execução opcional em PostgreSQL descartável."""

import os
from unittest.mock import patch

with patch('dotenv.load_dotenv'), patch.dict(os.environ, {
    'SECRET_KEY': 'configuracao-local-exclusiva-para-testes-do-trilha',
    'DATABASE_URL': 'sqlite:///:memory:',
    'DEBUG': 'False',
    'ALLOWED_HOSTS': 'localhost,127.0.0.1,testserver',
}):
    from .settings import *


DATABASES = {'default': {'ENGINE': 'django.db.backends.dummy'}}

if os.environ.get('TRILHA_TESTE_POSTGRES') == '1':
    DATABASES = {'default': {
        'ENGINE': 'django.db.backends.postgresql',
        'HOST': '127.0.0.1',
        'PORT': os.environ['TRILHA_TESTE_PG_PORT'],
        'USER': os.environ['TRILHA_TESTE_PG_USUARIO'],
        'PASSWORD': os.environ.get('TRILHA_TESTE_PG_SENHA', ''),
        'NAME': 'postgres',
        'TEST': {'NAME': 'trilha_us03_isolado'},
    }}
