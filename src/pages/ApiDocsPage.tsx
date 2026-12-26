import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { demoApi } from '../api/demoClient.ts';
import { StatusTag } from '../components/StatusTag.tsx';

interface OpenApiSpec {
  openapi: string;
  info: { title: string; version: string; description: string };
  paths: Record<string, Record<string, { summary: string; tags: string[]; security?: unknown[] }>>;
}

export const ApiDocsPage: React.FC = () => {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['openapi-spec'],
    queryFn: async () => {
      const res = await fetch('/api/openapi.json');
      if (!res.ok) throw new Error('Failed to load OpenAPI specification');
      return (await res.json()) as OpenApiSpec;
    },
  });

  if (isLoading) {
    return (
      <div className="bg-white border border-[#DED9CE] rounded-lg p-8 text-xs text-[#5C635D]">
        Loading OpenAPI 3.1 specification...
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-lg p-6 text-xs text-[#991B1B]">
        Could not fetch OpenAPI specification from /api/openapi.json.
      </div>
    );
  }

  const endpoints = Object.entries(data.paths).flatMap(([path, methods]) =>
    Object.entries(methods).map(([method, meta]) => ({
      path,
      method: method.toUpperCase(),
      ...meta,
    }))
  );

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#DED9CE] rounded-lg p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono text-[#9A7B4F]">OpenAPI {data.openapi} Specification</p>
          <h1 className="font-display text-2xl font-bold text-[#171A18] mt-1">{data.info.title}</h1>
          <p className="text-xs text-[#5C635D] mt-1 max-w-2xl">{data.info.description}</p>
        </div>
        <a
          href="/api/openapi.json"
          target="_blank"
          rel="noreferrer"
          onClick={(e) => {
            e.preventDefault();
            demoApi.getOverview().then(() => {
              const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = 'niyamsetu-openapi-3.1.json';
              a.click();
              URL.revokeObjectURL(url);
            });
          }}
          className="px-4 py-2 text-xs font-semibold bg-[#143D2B] text-[#F5F3EE] rounded whitespace-nowrap"
        >
          Download OpenAPI JSON
        </a>
      </div>

      <div className="bg-white border border-[#DED9CE] rounded-lg overflow-hidden">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#F5F3EE] border-b border-[#DED9CE] text-[#5C635D]">
            <tr>
              <th className="py-3 px-4 font-medium">Method</th>
              <th className="py-3 px-4 font-medium">Endpoint Path</th>
              <th className="py-3 px-4 font-medium">Domain Module</th>
              <th className="py-3 px-4 font-medium">Summary</th>
              <th className="py-3 px-4 font-medium">Auth Boundary</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#ECE9E1]">
            {endpoints.map((ep) => (
              <tr key={`${ep.method}-${ep.path}`}>
                <td className="py-3 px-4 font-mono font-bold text-[#143D2B]">{ep.method}</td>
                <td className="py-3 px-4 font-mono">{ep.path}</td>
                <td className="py-3 px-4 text-[#5C635D]">{ep.tags?.[0] ?? 'Platform'}</td>
                <td className="py-3 px-4">{ep.summary}</td>
                <td className="py-3 px-4">
                  <StatusTag status={ep.security ? 'verified' : 'active'} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
