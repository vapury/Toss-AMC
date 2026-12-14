import Link from 'next/link';
import { Monitor, TabletSmartphone, FileCheck2 } from 'lucide-react';

export default function HomePage() {
  return (
    <main className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6">
      <div className="max-w-2xl w-full text-center space-y-8">
        <div className="space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-100 text-blue-700 text-sm font-medium">
            <FileCheck2 className="w-4 h-4" />
            동물병원 전자 수술동의서 시스템
          </div>
          <h1 className="text-3xl font-bold text-slate-900">
            수술등중대진료 전자동의서
          </h1>
          <p className="text-slate-600">
            수의사법 시행규칙 별지 제11호서식 및 대한수의사회 권고 양식 기반
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Link
            href="/admin"
            className="group bg-white p-8 rounded-2xl border border-slate-200 shadow-sm hover:border-blue-500 hover:shadow-md transition-all text-left space-y-4"
          >
            <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center group-hover:bg-blue-600 group-hover:text-white transition-colors">
              <Monitor className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                병원 PC (수의사 / 데스크)
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                환자·수술 정보 입력, 단말기 전송 및 완료된 PDF 동의서 관리
              </p>
            </div>
          </Link>

          <Link
            href="/kiosk"
            className="group bg-white p-8 rounded-2xl border border-slate-200 shadow-sm hover:border-emerald-500 hover:shadow-md transition-all text-left space-y-4"
          >
            <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center group-hover:bg-emerald-600 group-hover:text-white transition-colors">
              <TabletSmartphone className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                토스 프론트 (보호자용)
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                보호자 확인, 따라쓰기 자필 입력 및 전자서명 키오스크 화면
              </p>
            </div>
          </Link>
        </div>
      </div>
    </main>
  );
}
