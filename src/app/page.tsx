import Link from "next/link";
import Image from "next/image";
import Logo from "@/components/Logo";
import ShopWall from "@/components/ShopWall";
import styles from "./page.module.css";

// The hanging mirror. One outline drives the glass, the rim and the shadow.
const MIRROR = "M112 38C178 2 250 34 318 30 402 25 486 -4 548 50 604 100 566 160 578 214 592 282 566 352 492 366 420 380 372 346 300 354 226 362 150 394 78 356 8 318 32 246 22 190 10 124 40 76 112 38Z";

export default function Home() {
  return (
    <main className={styles.shop}>
      <ShopWall mirrorId="mirror" />
      <div className={styles.mirror} id="mirror">
        <svg className={styles.glass} viewBox="0 0 600 392" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <clipPath id="glass"><path d={MIRROR} /></clipPath>
            <linearGradient id="room" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#e4ebf0" />
              <stop offset=".62" stopColor="#f6f8f9" />
              <stop offset="1" stopColor="#cfd8df" />
            </linearGradient>
            <linearGradient id="gloss" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#fff" stopOpacity=".75" />
              <stop offset=".3" stopColor="#fff" stopOpacity=".1" />
              <stop offset=".46" stopColor="#fff" stopOpacity=".5" />
              <stop offset=".5" stopColor="#fff" stopOpacity=".06" />
              <stop offset="1" stopColor="#fff" stopOpacity=".3" />
            </linearGradient>
            <linearGradient id="rim" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#f0e2bd" />
              <stop offset=".35" stopColor="#a98a4c" />
              <stop offset=".6" stopColor="#e9d6a4" />
              <stop offset="1" stopColor="#7d6230" />
            </linearGradient>
          </defs>
          <g clipPath="url(#glass)">
            <rect width="600" height="392" fill="url(#room)" />
            {/* The four booths across the room, seen in the mirror. */}
            <g opacity=".62">
              {[["#a9c8ec", 20], ["#2a3a86", 166], ["#c3202c", 312], ["#9aa4ae", 458]].map(([colour, x]) => (
                <g key={x}>
                  <rect x={x} y="236" width="122" height="160" fill="#fff" />
                  <rect x={Number(x) + 8} y="246" width="106" height="150" fill={String(colour)} />
                  {[22, 42, 63, 84].map((dx) => (
                    <rect key={dx} x={Number(x) + dx} y="246" width="6" height="150" fill="#000" opacity=".08" />
                  ))}
                </g>
              ))}
            </g>
            <path d="M60 0 200 118M260 0 318 118M500 0 430 118" stroke="#fff" strokeWidth="9" opacity=".7" />
            <rect width="600" height="392" fill="url(#gloss)" />
          </g>
          <path d={MIRROR} fill="none" stroke="url(#rim)" strokeWidth="9" vectorEffect="non-scaling-stroke" />
          <path d={MIRROR} fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
        </svg>
        <div className={styles.sign}>
          <p className={styles.kind}>셀프 사진관 <span>Self photo studio</span></p>
          <h1 className={styles.name}><Logo width={440} /></h1>
          <Link href="/booth" className={`slab ${styles.enter}`}>
            <span lang="ko">들어가기</span> Come in
          </Link>
        </div>
      </div>
      <p className={styles.note}>
        Photos are made on your device.
        <br />
        We never see them.
      </p>
      <div className={styles.cat}>
        <Image src="/stickers/cat-asleep.png" alt="" width={40} height={40} className={styles.asleep} />
        <Image src="/stickers/cat.png" alt="" width={50} height={50} className={styles.awake} />
      </div>
      <footer className={styles.footer}>
        <span suppressHydrationWarning>&copy; {new Date().getFullYear()} Anthony Zhou</span>
        <span>
          made for eva{" "}
          <svg viewBox="0 0 100 96" width="11" height="11" aria-label="with love" role="img">
            <path d="M50 90C20 68 6 51 8 32 10 14 34 6 50 28 66 6 90 14 92 32 94 51 80 68 50 90Z" fill="#c81c28" />
          </svg>
        </span>
        <a href="/licenses.txt">Licences</a>
      </footer>
    </main>
  );
}
