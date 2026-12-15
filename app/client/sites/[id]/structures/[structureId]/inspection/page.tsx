import { and, desc, eq, inArray } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import {
  structureTypes,
  siteStructures,
  constructionSites,
  constructionRecords,
  recordAssets,
  siteParticipants,
  users,
  inspectionRequests,
} from "@/lib/db/schema";
import { InspectionForm } from "@/components/inspection/inspection-form";

export const dynamic = "force-dynamic";

const ROLE_LABEL: Record<string, string> = {
  contractor_manager: "시공사 관리자",
  supervisor: "감독",
  assistant_supervisor: "보조감독",
  client_viewer: "발주처(열람)",
  client_manager: "발주처 관리자",
  site_agent: "현장대리인",
  site_manager: "현장소장",
  quality_manager: "품질관리자",
  foreman: "작업반장",
  other: "기타",
};

export default async function ClientInspectionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; structureId: string }>;
  searchParams: Promise<{ date?: string; reqId?: string; sub?: string; auto?: string }>;
}) {
  const { id, structureId } = await params;
  const { date, reqId, sub, auto } = await searchParams;
  const session = await auth();
  if (!session?.user) redirect("/login");

  const ssRows = await db
    .select({
      id: siteStructures.id,
      name: siteStructures.name,
      siteId: siteStructures.siteId,
      structureTypeId: siteStructures.structureTypeId,
      typeName: structureTypes.name,
    })
    .from(siteStructures)
    .innerJoin(structureTypes, eq(siteStructures.structureTypeId, structureTypes.id))
    .where(eq(siteStructures.id, structureId))
    .limit(1);
  const ss = ssRows[0];
  if (!ss || ss.siteId !== id) notFound();

  const siteRows = await db
    .select({
      projectName: constructionSites.projectName,
      districtName: constructionSites.districtName,
      address: constructionSites.address,
      contractorCompany: constructionSites.contractorCompany,
    })
    .from(constructionSites)
    .where(eq(constructionSites.id, id))
    .limit(1);
  const site = siteRows[0];

  // 세부공종
  const subTypes = await db
    .select({ id: structureTypes.id, name: structureTypes.name })
    .from(structureTypes)
    .where(and(eq(structureTypes.parentId, ss.structureTypeId), eq(structureTypes.isActive, true)))
    .orderBy(structureTypes.sortOrder);

  // 같은 현장의 공사감독원 목록
  const supervisors = await db
    .select({ id: users.id, name: users.name, branch: users.branch })
    .from(siteParticipants)
    .innerJoin(users, eq(siteParticipants.userId, users.id))
    .where(and(eq(siteParticipants.siteId, id), inArray(siteParticipants.participantRole, ["supervisor", "assistant_supervisor"])));

  // 요청자 후보: 현장 참여자 전체 (발주처가 대행 작성 시 선택)
  const participantRows = await db
    .select({ id: users.id, name: users.name, role: siteParticipants.participantRole })
    .from(siteParticipants)
    .innerJoin(users, eq(siteParticipants.userId, users.id))
    .where(eq(siteParticipants.siteId, id));
  const seen = new Set<string>();
  const requesters = participantRows
    .filter((p) => {
      if (seen.has(p.id)) return false;
      seen.add(p.id);
      return true;
    })
    .map((p) => ({ id: p.id, name: p.name, role: ROLE_LABEL[p.role] || "" }));

  // 기존 검측기록 (위치·부위·검측내용 자동연계용)
  const recs = await db
    .select({
      phaseTemplateId: constructionRecords.phaseTemplateId,
      subTypeId: constructionRecords.subTypeId,
      inspectionDate: constructionRecords.inspectionDate,
      inspectionContent: constructionRecords.inspectionContent,
      inspectionPartFromMain: constructionRecords.inspectionPartFromMain,
      inspectionPartFromSub: constructionRecords.inspectionPartFromSub,
      inspectionPartToMain: constructionRecords.inspectionPartToMain,
      inspectionPartToSub: constructionRecords.inspectionPartToSub,
      locationAddress: constructionRecords.locationAddress,
    })
    .from(constructionRecords)
    .where(eq(constructionRecords.siteStructureId, structureId));

  // 자료(사진/영상/도면/지도) 개수 확인용
  const assets = await db
    .select({
      id: recordAssets.id,
      inspectionDate: constructionRecords.inspectionDate,
      subTypeId: constructionRecords.subTypeId,
      assetType: recordAssets.assetType,
      fileName: recordAssets.fileName,
      mimeType: recordAssets.mimeType,
    })
    .from(recordAssets)
    .innerJoin(constructionRecords, eq(recordAssets.recordId, constructionRecords.id))
    .where(and(eq(constructionRecords.siteStructureId, structureId), eq(recordAssets.uploadStatus, "uploaded")));

  // 기존 요청서 목록
  const existingRequests = await db
    .select({
      id: inspectionRequests.id,
      inspectionDate: inspectionRequests.inspectionDate,
      inspectionMatter: inspectionRequests.inspectionMatter,
      status: inspectionRequests.status,
      subTypeId: inspectionRequests.subTypeId,
    })
    .from(inspectionRequests)
    .where(eq(inspectionRequests.siteStructureId, structureId))
    .orderBy(desc(inspectionRequests.inspectionDate));

  return (
    <InspectionForm
      initialSubTypeId={sub || ""}
      autoFill={auto === "1"}
      siteId={id}
      siteStructureId={ss.id}
      structureName={ss.name}
      typeName={ss.typeName}
      site={site ?? null}
      subTypes={subTypes}
      supervisors={supervisors}
      records={recs}
      assets={assets}
      existingRequests={existingRequests}
      requesters={requesters}
      initialDate={date ?? ""}
      initialReqId={reqId ?? ""}
      backHref={`/client/sites/${id}/structures/${structureId}`}
    />
  );
}
