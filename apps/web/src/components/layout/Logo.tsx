import svgPaths from "@/lib/assets/icons/logo-paths";

interface LogoProps {
    className?: string;
    textColor?: string;
    size?: 'small' | 'medium' | 'large';
}

export function Logo({ className = "", textColor = "white", size = "medium" }: LogoProps) {
    const sizes = {
        small: {
            svgHeight: 'h-[20px]',
            svgWidth: 'w-[85px]',
            textSize: 'text-[26px]',
            textHeight: 'h-[25px]',
            gap: 'gap-[1px]'
        },
        medium: {
            svgHeight: 'h-[32px]',
            svgWidth: 'w-[137px]',
            textSize: 'text-[41px]',
            textHeight: 'h-[40px]',
            gap: 'gap-[2px]'
        },
        large: {
            svgHeight: 'h-[48px]',
            svgWidth: 'w-[205px]',
            textSize: 'text-[62px]',
            textHeight: 'h-[61px]',
            gap: 'gap-[3px]'
        }
    };

    const currentSize = sizes[size];

    return (
        <div className={`flex ${currentSize.gap} items-end ${className}`}>
            <div className={`${currentSize.svgHeight} relative shrink-0 ${currentSize.svgWidth}`}>
                <svg className="block size-full" fill="none" preserveAspectRatio="none" viewBox="0 0 731 171">
                    <g>
                        <path d={svgPaths.p47e1cf0} fill={textColor} />
                        <path d={svgPaths.p1409ca80} fill={textColor} />
                        <path d={svgPaths.p2350b300} fill={textColor} />
                        <path d={svgPaths.p3e46a700} fill={textColor} />
                        <path d={svgPaths.p2797500} fill={textColor} />
                        <path d={svgPaths.p671d700} fill={textColor} />
                        <path d={svgPaths.p1e999200} fill={textColor} />
                    </g>
                </svg>
            </div>
            <p
                className={`${currentSize.textHeight} leading-[normal] relative shrink-0 ${currentSize.textSize}`}
                style={{ color: textColor, fontWeight: 700, fontFamily: 'var(--font-sora)' }}
            >
                core
            </p>
        </div>
    );
}