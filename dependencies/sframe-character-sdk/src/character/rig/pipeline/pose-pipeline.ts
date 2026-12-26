export interface PoseSolver<Context> {
  solve(context: Context): void
}

// Compile once per rig. The declared order also defines which stages may be replaced.
export function compilePosePipeline<Context, Id extends string>(
  stages: Record<Id, PoseSolver<Context>>,
  overrides: Partial<Record<Id, PoseSolver<Context>>>,
) {
  for (const [id, solver] of Object.entries(overrides)) {
    if (!Object.hasOwn(stages, id) || typeof (solver as PoseSolver<Context>)?.solve !== "function")
      throw Error("INVALID_POSE_SOLVER " + id)
  }
  const steps = (Object.keys(stages) as Id[]).map((id) => {
    const solver = Object.hasOwn(overrides, id) ? overrides[id]! : stages[id]
    return solver.solve.bind(solver)
  })
  return (context: Context) => {
    for (const solve of steps) solve(context)
  }
}
