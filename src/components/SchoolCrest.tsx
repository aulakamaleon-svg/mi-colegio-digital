import React from 'react';
import { GraduationCap } from 'lucide-react';

interface SchoolCrestProps {
  src?: string;
  name: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const sizeClasses: Record<NonNullable<SchoolCrestProps['size']>, string> = {
  sm: 'h-10 w-10 rounded-xl text-sm',
  md: 'h-12 w-12 rounded-2xl text-base',
  lg: 'h-16 w-16 rounded-2xl text-xl',
  xl: 'h-28 w-28 rounded-3xl text-3xl',
};

const iconSizes: Record<NonNullable<SchoolCrestProps['size']>, string> = {
  sm: 'h-5 w-5',
  md: 'h-6 w-6',
  lg: 'h-8 w-8',
  xl: 'h-12 w-12',
};

export const SchoolCrest: React.FC<SchoolCrestProps> = ({
  src,
  name,
  size = 'md',
  className = '',
}) => {
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    setFailed(false);
  }, [src]);

  if (src && !failed) {
    return (
      <div
        className={`shrink-0 overflow-hidden bg-white shadow-sm ring-1 ring-slate-900/5 flex items-center justify-center ${sizeClasses[size]} ${className}`}
      >
        <img
          src={src}
          alt={`Escudo de ${name}`}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-contain p-1"
        />
      </div>
    );
  }

  return (
    <div
      className={`shrink-0 bg-gradient-to-br from-blue-600 to-violet-600 text-white flex items-center justify-center font-display font-bold shadow-md shadow-indigo-600/20 ${sizeClasses[size]} ${className}`}
      aria-label={`Escudo de ${name}`}
    >
      <GraduationCap className={iconSizes[size]} aria-hidden="true" />
    </div>
  );
};
