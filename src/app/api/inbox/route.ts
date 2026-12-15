import { NextResponse } from 'next/server';
import fs from 'node:fs';
import path from 'node:path';
import { INBOX_DIR } from '@/lib/db';
import { parseChartPdf } from '@/lib/chart-parser';

export const dynamic = 'force-dynamic';

export interface InboxFileInfo {
  name: string;
  size: number;
  mtimeMs: number;
}

export async function GET() {
  try {
    if (!fs.existsSync(INBOX_DIR)) {
      fs.mkdirSync(INBOX_DIR, { recursive: true });
    }
    const entries = fs.readdirSync(INBOX_DIR);
    const files: InboxFileInfo[] = [];

    for (const name of entries) {
      if (name.startsWith('.') || name.startsWith('~$')) continue;
      if (!name.toLowerCase().endsWith('.pdf')) continue;
      const fullPath = path.join(INBOX_DIR, name);
      try {
        const stat = fs.statSync(fullPath);
        if (stat.isFile() && stat.size > 0) {
          files.push({
            name,
            size: stat.size,
            mtimeMs: stat.mtimeMs,
          });
        }
      } catch {
        // 쓰기 중인 파일 등은 스킵
      }
    }

    // 최신 파일이 맨 앞에 오도록 정렬
    files.sort((a, b) => b.mtimeMs - a.mtimeMs);
    return NextResponse.json(
      { files },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('Inbox scan error:', err);
    return NextResponse.json({ files: [] }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const body = await request.json();
  const rawName = String(body.filename || '');
  const action: 'apply' | 'delete' =
    body.action === 'delete' ? 'delete' : 'apply';

  // 경로 탈출 방지: 순수 파일명만 허용
  const safeName = path.basename(rawName);
  if (!safeName || !safeName.toLowerCase().endsWith('.pdf')) {
    return NextResponse.json(
      { error: '올바른 PDF 파일명이 아닙니다.' },
      { status: 400 }
    );
  }

  const fullPath = path.join(INBOX_DIR, safeName);
  if (!fs.existsSync(fullPath)) {
    return NextResponse.json(
      { error: '파일이 이미 삭제되었거나 존재하지 않습니다.' },
      { status: 404 }
    );
  }

  if (action === 'delete') {
    try {
      fs.unlinkSync(fullPath);
    } catch (err) {
      console.error('Inbox delete error:', err);
    }
    return NextResponse.json({ ok: true, deleted: true });
  }

  try {
    const pdfBytes = new Uint8Array(fs.readFileSync(fullPath));
    const parsed = await parseChartPdf(pdfBytes);

    // 분석 성공 직후 원본 PDF 파일 자동 삭제
    try {
      fs.unlinkSync(fullPath);
    } catch (delErr) {
      console.error('Inbox auto-delete after parse failed:', delErr);
    }

    return NextResponse.json({
      ok: true,
      patient: parsed.patient,
      items: parsed.items,
      summary: parsed.summary,
      deleted: true,
    });
  } catch (err) {
    console.error('Inbox parse error:', err);
    return NextResponse.json(
      { error: '차트 PDF 분석에 실패했습니다. 파일이 완전히 저장된 뒤 다시 시도해 주세요.' },
      { status: 500 }
    );
  }
}
