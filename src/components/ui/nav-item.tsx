import Link from "next/link";

interface NavItemProps {
  className?: string;
  href: string;
  text: string;
}

const NavItem: React.FC<NavItemProps> = ({ className, href, text }) => {
  return (
    <div className={`nav-item ${className}`}>
      <Link href={href}>{text}</Link>
    </div>
  );
};

export default NavItem;
