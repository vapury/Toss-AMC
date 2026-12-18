import { NextResponse } from 'next/server';
import { parseChartPdf, type ParsedChartPatient } from '@/lib/chart-parser';
import type { BloodTestHistoryPoint, BloodTestItem } from '@/lib/types';

export async function POST(request: Request) {
  const body = await request.json();
  const rawFiles: string[] = Array.isArray(body.files)
    ? body.files
    : body.fileDataUrl
      ? [body.fileDataUrl]
      : [];

  const pdfBuffers: Uint8Array[] = [];
  for (const dataUrl of rawFiles) {
    const match = String(dataUrl).match(/^data:application\/pdf;base64,(.+)$/);
    if (match) {
      pdfBuffers.push(new Uint8Array(Buffer.from(match[1], 'base64')));
    }
  }

  if (pdfBuffers.length === 0) {
    return NextResponse.json(
      { error: '차트 PDF 파일만 업로드할 수 있습니다.' },
      { status: 400 }
    );
  }

  try {
    let mergedPatient: ParsedChartPatient | null = null;

    type ItemAggregate = {
      item: BloodTestItem;
      points: Map<string, BloodTestHistoryPoint>;
      latestKey: string;
      latestSnapshot: Omit<BloodTestItem, 'history'>;
    };
    const aggregates = new Map<string, ItemAggregate>();
    const orderedCodes: string[] = [];
    const allDates = new Set<string>();

    const fillPatient = (
      current: ParsedChartPatient | null,
      incoming: ParsedChartPatient
    ): ParsedChartPatient | null => {
      if (incoming.test_date) allDates.add(incoming.test_date);
      if (!current) {
        if (incoming.pet_name || incoming.owner_name || incoming.test_date) {
          return { ...incoming };
        }
        return current;
      }

      const fillIfEmpty: (keyof ParsedChartPatient)[] = [
        'owner_name',
        'owner_phone',
        'owner_address',
        'pet_name',
        'pet_species',
        'pet_breed',
        'pet_sex',
        'pet_birth',
        'pet_weight',
      ];
      for (const key of fillIfEmpty) {
        if (!current[key] && incoming[key]) {
          current[key] = incoming[key];
        }
      }
      if (
        incoming.test_date &&
        (!current.test_date || incoming.test_date > current.test_date)
      ) {
        current.test_date = incoming.test_date;
      }
      return current;
    };

    for (const buf of pdfBuffers) {
      const res = await parseChartPdf(buf);
      mergedPatient = fillPatient(mergedPatient, res.patient);

      for (const it of res.items) {
        const originalHistory = it.history;
        const snapshot: Omit<BloodTestItem, 'history'> = { ...it };
        delete (snapshot as BloodTestItem).history;
        delete it.history;

        const points: BloodTestHistoryPoint[] =
          originalHistory && originalHistory.length >= 1
            ? originalHistory.map((p) => ({ ...p }))
            : [
                {
                  date: res.patient.test_date,
                  value: it.value,
                  value_text: it.value_text,
                  status: it.status,
                },
              ];

        const latestKey = points.reduce((max, p) => {
          const k = p.datetime || p.date;
          return k > max ? k : max;
        }, '');

        for (const p of points) {
          if (p.date) allDates.add(p.date);
        }

        let agg = aggregates.get(it.code);
        if (!agg) {
          const item: BloodTestItem = { ...snapshot };
          agg = {
            item,
            points: new Map<string, BloodTestHistoryPoint>(),
            latestKey,
            latestSnapshot: snapshot,
          };
          aggregates.set(it.code, agg);
          orderedCodes.push(it.code);
        } else if (latestKey > agg.latestKey) {
          agg.latestKey = latestKey;
          agg.latestSnapshot = snapshot;
          Object.assign(agg.item, snapshot);
        }

        for (const p of points) {
          const key = p.datetime || p.date;
          agg.points.set(key, p);
        }
      }
    }

    const mergedItems: BloodTestItem[] = [];
    for (const code of orderedCodes) {
      const agg = aggregates.get(code);
      if (!agg) continue;
      const points = Array.from(agg.points.values()).sort((a, b) =>
        (a.datetime || a.date).localeCompare(b.datetime || b.date)
      );
      const item: BloodTestItem = { ...agg.item };
      const latest = points[points.length - 1];
      if (latest) {
        item.value = latest.value;
        item.value_text = latest.value_text;
        item.status = latest.status;
      }
      if (points.length >= 2) {
        item.history = points;
      } else {
        delete item.history;
      }
      mergedItems.push(item);
    }

    const latestDate = Array.from(allDates).filter(Boolean).sort().pop() || '';
    if (mergedPatient) {
      if (latestDate) mergedPatient.test_date = latestDate;
    }

    if (mergedItems.length === 0) {
      return NextResponse.json(
        { error: 'PDF에서 혈액검사 항목을 찾지 못했습니다. 차트 출력 PDF인지 확인해 주세요.' },
        { status: 422 }
      );
    }

    const abnormal = mergedItems.filter((i) => i.status !== 'normal');
    const baseSummary =
      abnormal.length === 0
        ? `총 ${mergedItems.length}개 혈액검사 항목이 모두 정상 범위로 확인되었습니다.`
        : `총 ${mergedItems.length}개 항목 중 ${mergedItems.length - abnormal.length}개는 정상이며, ${Array.from(
            new Set(abnormal.map((i) => i.category))
          ).join('·')} 관련 ${abnormal.length}개 항목(${abnormal
            .map((i) => `${i.code}(${i.status === 'high' ? '높음' : '낮음'})`)
            .join(', ')})이 참고 범위를 벗어나 확인이 필요합니다.`;

    const mergedDates = Array.from(allDates).filter(Boolean).sort();
    const normalizedItems = mergedItems.filter((i) => {
      const h = i.history;
      if (!h || h.length < 2) return false;
      const latest = h[h.length - 1];
      return (
        latest.status === 'normal' &&
        h.slice(0, -1).some((p) => p.status !== 'normal')
      );
    });
    const trendBits: string[] = [];
    if (mergedDates.length >= 2) {
      trendBits.push(
        `검사 기간 ${mergedDates[0]} ~ ${mergedDates[mergedDates.length - 1]} (${mergedDates.length}회 검사)`
      );
    }
    if (normalizedItems.length > 0) {
      const codes = normalizedItems.map((i) => i.code);
      const shown = codes.slice(0, 3).join('·');
      const suffix = codes.length >= 3 ? ' 등' : '';
      trendBits.push(`${shown}${suffix} ${codes.length}개 항목 정상화`);
    }
    const summary = trendBits.length
      ? `${trendBits.join(' · ')}. ${baseSummary}`
      : baseSummary;

    return NextResponse.json({
      patient: mergedPatient,
      summary,
      items: mergedItems,
    });
  } catch (err) {
    console.error('Local PDF blood parse error:', err);
    return NextResponse.json(
      { error: '차트 PDF 분석 중 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}
