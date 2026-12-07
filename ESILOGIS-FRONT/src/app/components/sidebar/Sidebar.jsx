"use client";

import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation"; 
// Icons
import esilogislogo2 from "../../../../public/Images/esilogisLogo2.svg";
import Bell from "../../../../public/Images/Bell 02.svg";
import File from "../../../../public/Images/file.svg";
import Piechart from "../../../../public/Images/Pie Chart 01.svg";
import UserProfile from "../../../../public/Images/User Profile Group.svg";
import accountCircle from "../../../../public/Images/account_circle.svg"
import AlertOcta from "../../../../public/Images/Alert octagon.svg";
import workorderorange from "../../../../public/Images/work order orange.svg";
import BellO from "../../../../public/Images/Bell 3 Orange.svg"; 
import FileO from "../../../../public/Images/FileOrange.svg";
import PiechartO from "../../../../public/Images/Pie Chart 01 Orange.svg";
import UserProfileO from "../../../../public/Images/User Profile Orange.svg";
import  Settings  from "../../../../public/Images/settings.svg"
import  SettingsO  from "../../../../public/Images/settings orange.svg" 
import { useUnreadNotifications } from "@/hooks/useUnreadNotifications";

export default function Side({ email , role }) {
  const unreadNotifications = useUnreadNotifications();
  const [isOpen, setIsOpen] = useState(false);
  const [isSidebarFullyOpen, setIsSidebarFullyOpen] = useState(false);
  const [hoveredIndex, setHoveredIndex] = useState(null);
  const [windowWidth, setWindowWidth] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth : 1024
  );
  const router = useRouter();
  
  // Create refs for each menu item
  const itemRefs = useRef([]);

  // Calculate responsive sidebar widths based on screen size
  const getClosedWidth = () => {
    if (windowWidth < 640) return "70px";  // mobile
    return "130px"; // tablet and desktop keep the same rail width so content offsets line up
  };

  const getOpenWidth = () => {
    if (windowWidth < 640) return "180px";  // mobile
    // Keep the expanded rail wide enough for the longest submenu label
    // ("Preventive Interventions") on tablets as well as desktops.
    return "250px";
  };

  // Update window width on resize
  useEffect(() => {
    const handleResize = () => {
      setWindowWidth(window.innerWidth);
    };
    
    // Set initial width
    handleResize();
    
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Hide the labels/submenus as soon as the pointer leaves; the rail itself
  // eases back to its collapsed width through the CSS transition below.
  useEffect(() => {
    if (!isOpen) setIsSidebarFullyOpen(false);
  }, [isOpen]);

  const handleItemHover = (index) => {
    setHoveredIndex(index);
  };

  const handleLogout = () => {
    sessionStorage.removeItem("token");
    sessionStorage.removeItem("user");
    router.push("/login");
  };

  

  const navItems = [
  { 
    icon: Bell, 
    text: "Notification", 
    href: role === "ADMIN" ? "../../admin/notifications": "../../technician/notifications", 
    hover: BellO,
    submenu: [] // Empty submenu
  },
  {  
    text: "Work Orders",
    href: role === "ADMIN" ? "#" : "/technician/workOrders",
    icon: AlertOcta,
    hover: workorderorange,
    submenu: role === "ADMIN" ?  [
      { text: "Reported Issues", href: "/admin/reported-issues" }, 
      { text: "Preventive Interventions", href: "/admin/preventive-interventions" }
    ] : []
  },
  { 
    icon: Piechart, 
    text: "Dashboard", 
    href: role === "ADMIN" ? "/admin/dashboard" : "/technician/Dashboard", 
    hover: PiechartO,
    submenu: [] // Empty submenu
  },
 ...(role==="ADMIN" ? [{ 
    icon: File, 
    text: "File", 
    href: "/admin/files",
    hover: FileO,
    submenu: [] // Empty submenu
  }]: []),
  // Admin-only settings option
  ...(role === "ADMIN" ? [{ 
    icon: Settings,
    text: "Settings", 
    href: "#", 
    hover: SettingsO, 
    submenu: [ 
      { text: "Licence", href: "/about" }, 
      { text: "Technical Staff", href: "/admin/technical-staff" }, 
      { text: "Users", href: "/admin/users" },
      { text: "Locations", href: "/admin/locations" },
      { text: "Departments", href: "/admin/departments" },
      { text: "Equipments", href: "/admin/equipments" },
      { text: "Equipments Type", href: "/admin/equipments/equipement-types" },
    ]
  }] : []), 
  ...(role != "ADMIN" ? [{icon:UserProfile, 
    hover: UserProfileO, 
    text : "Technical Staff", 
    href:"../../technician/technical-staff", 
    submenu: []
  }] : []),
];
  return (
    <nav
      className="app-sidebar-rail absolute flex flex-col rounded-2xl h-[calc(100vh-8px)] bg-black z-50"
      role="navigation"
      data-open={isOpen ? "true" : "false"}
      style={{ width: isOpen ? getOpenWidth() : getClosedWidth() }}
      onTransitionEnd={(event) => {
        if (event.target === event.currentTarget && event.propertyName === "width" && isOpen) {
          setIsSidebarFullyOpen(true);
        }
      }}
      onMouseEnter={() => setIsOpen(true)}
      onMouseLeave={() => setIsOpen(false)}
    >
      {/* Logo */}
      <div className="p-5 pt-[clamp(1rem,4vh,2.5rem)] w-full flex items-center justify-center">
        <Image src={esilogislogo2} alt="Esilogis Logo" className="ml-1 max-w-full h-auto" />
      </div>
      
      {/* Divider */}
      <div className="w-full flex flex-col items-center justify-center">
        <div
          className="sidebar-divider h-[2px] bg-white"
          data-open={isOpen ? "true" : "false"}
        />
      </div>
      
      {/* Navigation Items */}
      <ul className="w-full flex-1 min-h-0 overflow-hidden flex flex-col">
        {navItems.map((item, index) => (
          <motion.li
            key={index}
            ref={el => itemRefs.current[index] = el}
            className="w-full relative group shrink-0"
            onMouseEnter={() => handleItemHover(index)}
            onMouseLeave={() => setHoveredIndex(null)}
          >
            <Link href={item.href} className="sidebar-nav-link flex items-center gap-2 sm:gap-3 md:gap-4 py-[clamp(0.75rem,2.6vh,1.5rem)] pl-4 sm:pl-6 md:pl-8">
              <div className="relative ml-2 sm:ml-3 md:ml-4 w-[20px] h-[20px] sm:w-[22px] sm:h-[22px] md:w-[25px] md:h-[25px]">
                {/* Render both icons and cross-fade so the first hover does not
                    flash while the orange icon is still being loaded. */}
                <Image
                  src={item.icon}
                  width={25}
                  height={25}
                  alt=""
                  className={`w-full h-full transition-opacity duration-200 ${hoveredIndex === index ? "opacity-0" : "opacity-100"}`}
                />
                <Image
                  src={item.hover}
                  width={25}
                  height={25}
                  alt=""
                  className={`absolute inset-0 w-full h-full transition-opacity duration-200 ${hoveredIndex === index ? "opacity-100" : "opacity-0"}`}
                />
                {unreadNotifications > 0 && item.href?.includes("notifications") && (
                  <span
                    className="absolute -top-1.5 -right-2 z-10 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#EA8B00] px-1 text-[10px] font-semibold leading-none text-white"
                    aria-label={`${unreadNotifications} unread notifications`}
                  >
                    {unreadNotifications > 99 ? "99+" : unreadNotifications}
                  </span>
                )}
              </div>
              {isSidebarFullyOpen && (
                <p
                  className={`sidebar-label whitespace-nowrap font-oxanium font-semibold text-xs sm:text-sm md:text-base transition-colors duration-200 ${hoveredIndex === index ? "text-[#EA8B00]" : "text-white"}`}
                >
                  {item.text}
                </p>
              )}
            </Link>
            
            {item.submenu.length > 0 && (
              <div
                className="sidebar-submenu w-full"
                data-shown={hoveredIndex === index && isSidebarFullyOpen ? "true" : "false"}
                aria-hidden={!(hoveredIndex === index && isSidebarFullyOpen)}
              >
                <div className="sidebar-submenu-inner">
                  <div className="flex flex-col mt-1 pb-1 w-full pl-12 sm:pl-16 md:pl-[90px] pr-2">
                    {item.submenu.map((subItem, subIndex) => (
                      <Link href={subItem.href} 
                        key={subIndex}
                        className="sidebar-submenu-link py-0 text-[clamp(0.625rem,1.65vh,0.8125rem)] leading-[1.6] text-white font-oxanium font-extralight opacity-80 hover:text-[#EA8B00] transition-colors duration-200"
                      >
                        {subItem.text}
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </motion.li>
        ))}
      </ul>
      
      {/* Bottom Profile Info */}
      <div className="sidebar-profile w-full h-[clamp(7rem,19vh,8.6875rem)] mt-auto items-start justify-center p-3 sm:p-4 md:p-6 flex flex-col ">        
       <div className="w-full h-12 flex flex-row items-center ">
  <Image src={accountCircle} alt="Profile Icon" width={40} height={40} className="ml-2 sm:ml-2.5 md:ml-[13px] w-8 h-8 sm:w-10 sm:h-10 md:w-12 md:h-12" /> 
  <div className="w-full h-full flex flex-col justify-start  "> 
  {isSidebarFullyOpen && ( 
    <>
      <h1
        className="sidebar-profile-label text-white text-[10px] sm:text-[12px] md:text-[13px] font-outfit whitespace-nowrap ml-0.5 "
      >
        {email}
        <br />
        <span className="font-extralight opacity-55 text-[8px] sm:text-[10px] md:text-[13px]">{role}</span>
      </h1> 
      <AnimatePresence>
        {isSidebarFullyOpen && (
          <motion.button 
            onClick={handleLogout} 
            className="bg-black text-xs border-2 rounded-4xl border-white text-white py-0.5 hover:bg-white hover:text-black transition-colors"
            initial={{ opacity: 0, y: 10, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 5, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 300, damping: 20, delay: 0.1 }}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
          >
            Log out
          </motion.button>
        )}
      </AnimatePresence>
    </>
  )}  
  </div>
</div>
     
      </div>
    </nav>
  );
}
