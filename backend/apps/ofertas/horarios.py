"""Horários oficiais dos turnos utilizados no modo de matrícula."""
from datetime import time

HORARIOS_UECE = frozenset({
    (time(7, 30), time(9, 10)),
    (time(9, 20), time(11, 0)),
    (time(11, 10), time(12, 0)),
    (time(12, 0), time(12, 50)),
    (time(13, 20), time(15, 0)),
    (time(15, 10), time(16, 50)),
    (time(17, 0), time(17, 50)),
    (time(18, 30), time(20, 10)),
    (time(20, 20), time(22, 0)),
})
