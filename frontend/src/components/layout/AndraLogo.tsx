import type{ CSSProperties } from "react";

interface AndraLogoProps{
    width?:number;
    colour?:string;
    className?:string;
}

export default function AndraLogo({
    width=140,
    colour="currentColor",
    className,
}:AndraLogoProps){
    const url='url("/brand/logo.svg")';
    const style:CSSProperties={
        display:"inline-block",
        width,
        maxWidth:"100%",
        aspectRatio:"1912.43 / 1122.56",
        backgroundColor:colour,
        maskImage:url,
        maskSize:"contain",
        maskRepeat:"no-repeat",
        maskPosition:"center",
        WebkitMaskImage:url,
        WebkitMaskSize:"contain",
        WebkitMaskRepeat:"no-repeat",
        WebkitMaskPosition:"center",
    };
    return(
        <span
            className={className}
            style={style}
            role="img"
            aria-label="Andra"
        />
    );
}
