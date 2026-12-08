import math
from typing import Any, Dict, List

try:
    from ortools.linear_solver import pywraplp
    ORTOOLS_AVAILABLE = True
except Exception:
    ORTOOLS_AVAILABLE = False


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    d_lat = math.radians(lat2 - lat1)
    d_lon = math.radians(lon2 - lon1)
    a = (
        math.sin(d_lat / 2) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(d_lon / 2) ** 2
    )
    return r * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def compute_demand(
    affected_population: int,
    per_person_rates: Dict[str, Dict[str, Any]],
    planning_period_days: int = 3,
) -> Dict[str, Dict[str, Any]]:
    pop = max(0, affected_population)
    days = max(1, planning_period_days)
    result: Dict[str, Dict[str, Any]] = {}
    for category, spec in per_person_rates.items():
        rate = float(spec.get("rate", 1.0))
        unit = str(spec.get("unit", "units"))
        result[category] = {"quantity": math.ceil(pop * rate * days), "unit": unit}
    return result


def compute_zone_priorities(
    zones: List[Dict[str, Any]], weights: Dict[str, float]
) -> List[Dict[str, Any]]:
    sev_map = {"LOW": 0.25, "MODERATE": 0.5, "HIGH": 0.75, "CRITICAL": 1.0}
    max_pop = max([int(z.get("affectedPopulation", 0)) for z in zones] + [1])
    scored = []
    for z in zones:
        pop_norm = max(0, int(z.get("affectedPopulation", 0))) / max_pop
        sev_norm = sev_map.get(str(z.get("severity", "MODERATE")).upper(), 0.5)
        urg_norm = min(1.0, max(0.0, float(z.get("urgencyScore", 0.5))))
        vuln_norm = min(1.0, max(0.0, float(z.get("accessVulnerability", 0.5))))
        score = (
            weights.get("urgency", 0.35) * urg_norm
            + weights.get("populationAffected", 0.30) * pop_norm
            + weights.get("riskSeverity", 0.20) * sev_norm
            + weights.get("accessVulnerability", 0.15) * vuln_norm
        )
        scored.append({**z, "computedPriority": round(score, 4)})
    scored.sort(key=lambda item: item["computedPriority"], reverse=True)
    return scored


def solve_ortools_allocation_demo(
    supply_by_warehouse: Dict[str, int],
    demand_by_zone: Dict[str, int],
    distance_matrix: Dict[tuple[str, str], float],
) -> Dict[str, Any]:
    """Optional Google OR-Tools LP optimizer for minimum-distance supply allocation."""
    if not ORTOOLS_AVAILABLE or not supply_by_warehouse or not demand_by_zone:
        return {"usedOrTools": False}

    solver = pywraplp.Solver.CreateSolver("GLOP")
    if not solver:
        return {"usedOrTools": False}

    x = {}
    for wh_id in supply_by_warehouse:
        for z_id in demand_by_zone:
            x[(wh_id, z_id)] = solver.NumVar(0.0, solver.infinity(), f"x_{wh_id}_{z_id}")

    for wh_id, cap in supply_by_warehouse.items():
        solver.Add(sum(x[(wh_id, z_id)] for z_id in demand_by_zone) <= max(0, cap))

    for z_id, dem in demand_by_zone.items():
        solver.Add(sum(x[(wh_id, z_id)] for wh_id in supply_by_warehouse) <= max(0, dem))

    # Maximize served units minus tiny distance penalty
    objective = solver.Objective()
    for (wh_id, z_id), var in x.items():
        dist = distance_matrix.get((wh_id, z_id), 10.0)
        objective.SetCoefficient(var, 1000.0 - dist)
    objective.SetMaximization()

    status = solver.Solve()
    if status != pywraplp.Solver.OPTIMAL:
        return {"usedOrTools": True, "status": "NON_OPTIMAL"}

    assignments = [
        {"warehouseId": wh_id, "zoneId": z_id, "quantity": round(var.solution_value(), 2)}
        for (wh_id, z_id), var in x.items()
        if var.solution_value() > 0.01
    ]
    return {"usedOrTools": True, "status": "OPTIMAL", "assignments": assignments}
