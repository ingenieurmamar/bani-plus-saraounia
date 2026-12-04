import { motion } from 'framer-motion';

/** Logo BANI+ : bouclier (protection des données) + croix médicale + pulsation cardiaque. */
export default function Logo({ size = 40, text = true, animated = false, light = false }) {
  const id = `g${size}${light ? 'l' : 'd'}`;
  return (
    <span className="logo" style={{ '--s': `${size}px` }}>
      <motion.svg
        width={size} height={size} viewBox="0 0 64 64" aria-hidden="true"
        initial={animated ? { scale: 0.6, rotate: -12, opacity: 0 } : false}
        animate={animated ? { scale: 1, rotate: 0, opacity: 1 } : undefined}
        transition={{ type: 'spring', stiffness: 160, damping: 14 }}
      >
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#2dd4bf" /><stop offset="1" stopColor="#818cf8" />
          </linearGradient>
        </defs>
        <path d="M32 3c8 5.5 16 7 24 7v22c0 15-10 24.5-24 29C18 56.5 8 47 8 32V10c8 0 16-1.5 24-7Z" fill={`url(#${id})`} />
        <path d="M27 17h10v10h10v10H37v10H27V37H17V27h10Z" fill="#fff" opacity=".96" />
        <motion.path
          d="M10 33h13l4-7 6 15 4-8h17" fill="none" stroke="#0f172a" strokeOpacity=".55" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"
          initial={animated ? { pathLength: 0 } : false}
          animate={animated ? { pathLength: 1 } : undefined}
          transition={{ duration: 1.2, delay: 0.4, ease: 'easeInOut' }}
        />
      </motion.svg>
      {text && (
        <span className="logo-text" style={{ color: light ? '#fff' : undefined }}>
          BANI<span className="plus">+</span>
        </span>
      )}
    </span>
  );
}
