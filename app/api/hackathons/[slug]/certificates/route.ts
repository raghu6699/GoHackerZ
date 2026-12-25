import { NextResponse } from "next/server";
import { getCertificatesForHackathon } from "@/lib/participant-store";
import { isDbAvailable } from "@/lib/prisma";
import { getCertificateOverview } from "@/lib/scale-queries";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  try {
    if (isDbAvailable()) {
      const q = new URL(request.url).searchParams.get("q") || undefined;
      return NextResponse.json({ success: true, ...(await getCertificateOverview(slug, q)) });
    }
    const certs = await getCertificatesForHackathon(slug);
    return NextResponse.json({
      success: true,
      certificates: certs,
      total: certs.length,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || "Failed to fetch certificates" },
      { status: 500 }
    );
  }
}
