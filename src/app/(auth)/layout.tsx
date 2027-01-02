import { Brand } from "@/components/brand";
import { LanguageProvider } from "@/components/language";
import { getLanguage } from "@/server/language";
import { authTexts } from "@/texts/auth";

const BAR_HEIGHTS = [150, 210, 185, 270, 245, 330, 390, 360, 470];

/** Sales that grow, bar by bar, and pass the goal. */
function Drawing() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 700 800"
      preserveAspectRatio="xMidYMax slice"
      className="absolute inset-0 size-full"
    >
      {BAR_HEIGHTS.map((height, index) => (
        <rect
          key={index}
          x={40 + index * 72}
          y={560 - height}
          width="44"
          height={height}
          rx="4"
          fill="var(--panel-bar)"
          opacity={0.12 + index * 0.085}
        />
      ))}
      <path
        d="M20 190H690"
        stroke="var(--panel-foreground)"
        strokeWidth="2"
        strokeDasharray="6 8"
        opacity="0.6"
      />
    </svg>
  );
}

export default async function AuthLayout({ children }: LayoutProps<"/">) {
  const language = await getLanguage();
  return (
    <LanguageProvider language={language} setsPage>
      <div className="grid flex-1 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="relative hidden flex-col justify-end overflow-hidden bg-panel p-12 text-panel-foreground lg:flex">
          <Drawing />
          <p className="relative max-w-md font-heading text-5xl leading-tight font-medium tracking-tight">
            {authTexts[language].slogan}
          </p>
        </div>
        <div className="flex min-w-0 flex-col gap-8 p-4 sm:p-8">
          <Brand />
          <main className="m-auto w-full max-w-90">{children}</main>
        </div>
      </div>
    </LanguageProvider>
  );
}
