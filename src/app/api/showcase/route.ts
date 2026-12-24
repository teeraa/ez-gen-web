import { getShowcase, loadShowcase } from "@/lib/showcase"

/** The landing page asks here for the clips when it was rendered while the API had none to give. */
export async function GET() {
  const cached = await getShowcase()
  const items = cached.length ? cached : await loadShowcase(8000)
  return Response.json({ items }, { headers: { "Cache-Control": "no-store" } })
}
