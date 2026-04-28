import { NextResponse } from 'next/server';
import deviceLib from '@/lib/di_device_library.json';

export async function GET() {
  return new NextResponse(JSON.stringify(deviceLib, null, 2), {
    headers: {
      'Content-Type': 'application/json',
      'Content-Disposition': `attachment; filename="di_device_library_v${deviceLib.library_version}.json"`,
    },
  });
}
