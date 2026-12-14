"""
Módulo de paridad en Python para extracción de rasgos y cálculo de etiqueta objetivo.

Implementa exactamente la misma especificación formal que backend/src/ml/rasgos.ts,
permitiendo entrenamiento offline reproducible y verificación de paridad al 100%.
"""

from typing import Any, Dict, List, Optional, Set, Tuple


CLAVES_RASGOS = [
    "semestre_t",
    "creditos_inscritos_t",
    "tasa_acreditacion_t",
    "promedio_t",
    "reprobadas_t",
    "reprobadas_acumuladas",
    "repeticiones_t",
    "delta_promedio",
    "periodos_con_reprobacion",
    "brecha_avance_pct",
]


def comparar_periodos(a: str, b: str) -> int:
    """Ordena periodos cronológicamente (e.g. 2024-1, 2024-2)."""
    def parse_p(p: str) -> Tuple[int, int]:
        partes = p.split("-")
        try:
            return int(partes[0]), int(partes[1])
        except (ValueError, IndexError):
            return 0, 0

    p_a = parse_p(a)
    p_b = parse_p(b)
    if p_a[0] != p_b[0]:
        return p_a[0] - p_b[0]
    return p_a[1] - p_b[1]


def clasificar_registro_asignatura(
    reg: Dict[str, Any], umbral_aprobatorio: int = 70
) -> str:
    """Clasifica un registro de asignatura según criterios institucionales TecNM."""
    resultado = reg.get("resultado")
    calif = reg.get("calificacion")

    if resultado == "en_curso":
        return "en_curso"
    if resultado == "pendiente":
        return "pendiente"
    if resultado == "sin_registro" or calif is None:
        return "sin_registro"

    # Inconsistencia lógica
    if resultado == "aprobado" and calif < umbral_aprobatorio:
        return "inconsistencia"
    if resultado == "reprobado" and calif >= umbral_aprobatorio:
        return "inconsistencia"

    if resultado == "aprobado" and calif >= umbral_aprobatorio:
        return "acreditada"
    if resultado == "reprobado":
        return "no_acreditada"

    return "sin_registro"


def calcular_creditos_esperados(plan: Dict[str, Any], semestre_objetivo: int) -> int:
    """Calcula créditos esperados hasta el semestre según materias del plan."""
    if semestre_objetivo <= 0 or not plan or "materias" not in plan:
        return 0
    return sum(
        m.get("creditos", 0)
        for m in plan.get("materias", [])
        if m.get("semestre", 0) <= semestre_objetivo
    )


def extraer_rasgos_periodo(
    historial: List[Dict[str, Any]],
    periodo_t: str,
    plan: Optional[Dict[str, Any]] = None,
    umbral_aprobatorio: int = 70,
) -> Dict[str, Any]:
    """
    Extrae el vector de 10 rasgos curriculares para un corte T sin fuga de información.
    """
    periodos_set = sorted(
        list(set(r["periodo"] for r in historial if "periodo" in r)),
        key=lambda x: [int(p) if p.isdigit() else 0 for p in x.split("-")],
    )

    if periodo_t not in periodos_set:
        raise ValueError(f"El periodo '{periodo_t}' no existe en el historial.")

    indice_t = periodos_set.index(periodo_t)
    periodos_hasta_t = periodos_set[: indice_t + 1]
    periodo_anterior = periodos_set[indice_t - 1] if indice_t > 0 else None

    registros_t = [r for r in historial if r.get("periodo") == periodo_t]

    semestres_t = [
        r.get("semestre_cursado")
        for r in registros_t
        if isinstance(r.get("semestre_cursado"), int) and r.get("semestre_cursado", 0) > 0
    ]
    semestre_t = max(semestres_t) if semestres_t else (indice_t + 1)

    creditos_inscritos_t = 0
    creditos_acreditados_t = 0
    reprobadas_t = 0
    repeticiones_t = 0
    suma_calif_t = 0.0
    conteo_calif_t = 0

    for reg in registros_t:
        cr = reg.get("creditos", 0)
        creditos_inscritos_t += cr
        estado = clasificar_registro_asignatura(reg, umbral_aprobatorio)

        if estado == "acreditada":
            creditos_acreditados_t += cr
        elif estado == "no_acreditada":
            reprobadas_t += 1

        if reg.get("oportunidad", 1) >= 2:
            repeticiones_t += 1

        calif = reg.get("calificacion")
        if calif is not None:
            suma_calif_t += float(calif)
            conteo_calif_t += 1

    tasa_acreditacion_t = (
        round(creditos_acreditados_t / creditos_inscritos_t, 4)
        if creditos_inscritos_t > 0
        else 0.0
    )
    promedio_t = (
        round(suma_calif_t / conteo_calif_t, 2) if conteo_calif_t > 0 else 0.0
    )

    delta_promedio = 0.0
    if periodo_anterior is not None:
        regs_prev = [r for r in historial if r.get("periodo") == periodo_anterior]
        suma_prev = 0.0
        conteo_prev = 0
        for reg in regs_prev:
            calif = reg.get("calificacion")
            if calif is not None:
                suma_prev += float(calif)
                conteo_prev += 1
        if conteo_prev > 0:
            promedio_prev = round(suma_prev / conteo_prev, 2)
            delta_promedio = round(promedio_t - promedio_prev, 2)

    reprobadas_acumuladas = 0
    periodos_con_reprobacion = 0

    for i in range(indice_t):
        p = periodos_set[i]
        regs_p = [r for r in historial if r.get("periodo") == p]
        reprobo_en_p = False
        for reg in regs_p:
            estado = clasificar_registro_asignatura(reg, umbral_aprobatorio)
            if estado == "no_acreditada":
                reprobadas_acumuladas += 1
                reprobo_en_p = True
        if reprobo_en_p:
            periodos_con_reprobacion += 1

    reprobadas_acumuladas += reprobadas_t

    brecha_avance_pct = 0.0
    creditos_totales_plan = (
        plan.get("creditos_totales_oficiales", 260) if plan else 260
    )

    if plan:
        claves_contadas: Set[str] = set()
        creditos_acumulados = 0
        for reg in historial:
            if reg.get("periodo") not in periodos_hasta_t:
                continue
            estado = clasificar_registro_asignatura(reg, umbral_aprobatorio)
            clave = reg.get("materia_plan_clave") or reg.get("clave", "")
            if estado == "acreditada" and clave not in claves_contadas:
                claves_contadas.add(clave)
                creditos_acumulados += reg.get("creditos", 0)

        creditos_esperados = calcular_creditos_esperados(plan, semestre_t)
        brecha = max(0, creditos_esperados - creditos_acumulados)
        brecha_avance_pct = round(brecha / creditos_totales_plan, 4)

    return {
        "semestre_t": semestre_t,
        "creditos_inscritos_t": creditos_inscritos_t,
        "tasa_acreditacion_t": tasa_acreditacion_t,
        "promedio_t": promedio_t,
        "reprobadas_t": reprobadas_t,
        "reprobadas_acumuladas": reprobadas_acumuladas,
        "repeticiones_t": repeticiones_t,
        "delta_promedio": delta_promedio,
        "periodos_con_reprobacion": periodos_con_reprobacion,
        "brecha_avance_pct": brecha_avance_pct,
    }


def calcular_etiqueta_objetivo(
    historial: List[Dict[str, Any]],
    periodo_t1: str,
    umbral_insuficiente: float = 0.80,
    umbral_aprobatorio: int = 70,
) -> Dict[str, Any]:
    """
    Calcula la etiqueta observada en T+1.
    """
    regs_t1 = [r for r in historial if r.get("periodo") == periodo_t1]

    if not regs_t1:
        return {
            "valida": False,
            "etiqueta": 0,
            "creditos_inscritos": 0,
            "creditos_acreditados": 0,
            "tasa_acreditacion": 0.0,
            "motivo_exclusion": "Sin asignaturas registradas en T+1",
        }

    creditos_inscritos = 0
    creditos_acreditados = 0
    auditables = 0

    for reg in regs_t1:
        cr = reg.get("creditos", 0)
        creditos_inscritos += cr
        estado = clasificar_registro_asignatura(reg, umbral_aprobatorio)

        if estado == "inconsistencia":
            return {
                "valida": False,
                "etiqueta": 0,
                "creditos_inscritos": 0,
                "creditos_acreditados": 0,
                "tasa_acreditacion": 0.0,
                "motivo_exclusion": f"Inconsistencia en asignatura {reg.get('clave')} en T+1",
            }

        if estado == "acreditada":
            creditos_acreditados += cr
            auditables += 1
        elif estado == "no_acreditada":
            auditables += 1

    if creditos_inscritos == 0:
        return {
            "valida": False,
            "etiqueta": 0,
            "creditos_inscritos": 0,
            "creditos_acreditados": 0,
            "tasa_acreditacion": 0.0,
            "motivo_exclusion": "Carga de créditos inscritos en T+1 es cero",
        }

    if auditables == 0:
        return {
            "valida": False,
            "etiqueta": 0,
            "creditos_inscritos": creditos_inscritos,
            "creditos_acreditados": 0,
            "tasa_acreditacion": 0.0,
            "motivo_exclusion": "Corte incompleto en T+1 (materias sin calificación auditable)",
        }

    tasa = round(creditos_acreditados / creditos_inscritos, 4)
    etiqueta = 1 if tasa < umbral_insuficiente else 0

    return {
        "valida": True,
        "etiqueta": etiqueta,
        "creditos_inscritos": creditos_inscritos,
        "creditos_acreditados": creditos_acreditados,
        "tasa_acreditacion": tasa,
    }

