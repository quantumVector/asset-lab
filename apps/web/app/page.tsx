import CatalogStatus from "./catalog-status";

export default function Home() {
  return (
    <div className="grid items-center gap-10 md:grid-cols-[1.1fr_1fr]">
      <section>
        <p className="caption mb-5">Библиотека моделей</p>
        <CatalogStatus />
      </section>
      <svg aria-hidden="true" className="diagram mx-auto w-full max-w-[min(100%,38vh)] md:max-w-none"
        viewBox="0 0 400 360" fill="none" stroke="currentColor" strokeLinejoin="round">
        <defs>
          <pattern id="dots" width="20" height="20" patternUnits="userSpaceOnUse">
            <circle cx="10" cy="10" r="1" fill="currentColor" stroke="none" opacity=".32" />
          </pattern>
        </defs>
        <path d="M0 0H400V360H0Z" fill="url(#dots)" stroke="none" />
        <g opacity=".48" strokeDasharray="4 5">
          <path d="M200 16V345M23 135l354 204M377 135 23 339M80 116V247M320 116V247" />
        </g>
        <path d="m200 176 120 69-120 69-120-69Z" fill="var(--accent)" fillOpacity=".06" />
        <path d="m200 135 120 69-120 69-120-69Z" fill="var(--accent)" fillOpacity=".13" />
        <path d="m200 94 120 69-120 69-120-69Z" fill="var(--accent)" fillOpacity=".26" />
        <path d="m200 44 120 69-120 69-120-69Z" fill="var(--accent)" />
        <path d="m120 90 120 69m-80-92 120 69m0-46-120 69m80-92-120 69" stroke="var(--surface)" opacity=".55" />
        <path d="M8 20h24m-12-12v24m348 308h24m-12-12v24" />
      </svg>
    </div>
  );
}
