import React from "react";
import {
  ArchiveIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowsDownUpIcon,
  ArrowUpRightIcon,
  SealCheckIcon,
  BellIcon,
  BookmarkIcon,
  BriefcaseIcon,
  BuildingsIcon,
  CalendarDotsIcon,
  ChartBarIcon,
  CheckIcon,
  ChecksIcon,
  CaretDownIcon,
  CaretLeftIcon,
  CaretRightIcon,
  CaretUpIcon,
  WarningCircleIcon,
  QuestionIcon,
  ClockIcon,
  CloudCheckIcon,
  CoffeeIcon,
  CopyIcon,
  DownloadSimpleIcon,
  DotsThreeIcon,
  EyeIcon,
  EyeSlashIcon,
  FilePlusIcon,
  FileTextIcon,
  GlobeIcon,
  HeartIcon,
  ClockCounterClockwiseIcon,
  HouseSimpleIcon,
  TrayIcon,
  LaptopIcon,
  LinkIcon,
  SignOutIcon,
  EnvelopeOpenIcon,
  MapPinIcon,
  ArrowsOutSimpleIcon,
  ChatCircleIcon,
  ChatCircleDotsIcon,
  ArrowsInSimpleIcon,
  DesktopIcon,
  PencilIcon,
  PhoneIcon,
  PlusIcon,
  ArrowCounterClockwiseIcon,
  MagnifyingGlassIcon,
  MagnifyingGlassMinusIcon,
  PaperPlaneTiltIcon,
  SlidersHorizontalIcon,
  TrashIcon,
  WarningIcon,
  ArrowUUpLeftIcon,
  UserIcon,
  UsersIcon,
  XIcon,
} from "@phosphor-icons/react";
function icon(Glyph, weight = "regular") {
  return function Icon({ size = 24, fill, color, ...props }) {
    const solid = fill && fill !== "none";
    return (
      <Glyph
        size={size}
        color={solid ? fill : color}
        weight={solid ? "fill" : weight}
        aria-hidden="true"
        {...props}
      />
    );
  };
}
export const Archive = icon(ArchiveIcon);
export const ArrowLeft = icon(ArrowLeftIcon);
export const ArrowRight = icon(ArrowRightIcon);
export const ArrowUpDown = icon(ArrowsDownUpIcon);
export const ArrowUpRight = icon(ArrowUpRightIcon);
export const BadgeCheck = icon(SealCheckIcon);
export const Bell = icon(BellIcon);
export const Bookmark = icon(BookmarkIcon);
export const BriefcaseBusiness = icon(BriefcaseIcon);
export const Building2 = icon(BuildingsIcon);
export const CalendarDays = icon(CalendarDotsIcon);
export const ChartNoAxesColumn = icon(ChartBarIcon);
export const Check = icon(CheckIcon);
export const CheckCheck = icon(ChecksIcon);
export const ChevronDown = icon(CaretDownIcon);
export const ChevronLeft = icon(CaretLeftIcon);
export const ChevronRight = icon(CaretRightIcon);
export const ChevronUp = icon(CaretUpIcon);
export const CircleAlert = icon(WarningCircleIcon);
export const CircleHelp = icon(QuestionIcon);
export const Clock3 = icon(ClockIcon);
export const CloudCheck = icon(CloudCheckIcon);
export const Coffee = icon(CoffeeIcon);
export const Copy = icon(CopyIcon);
export const Download = icon(DownloadSimpleIcon);
export const Ellipsis = icon(DotsThreeIcon, "bold");
export const Eye = icon(EyeIcon);
export const EyeOff = icon(EyeSlashIcon);
export const FilePlus2 = icon(FilePlusIcon);
export const FileText = icon(FileTextIcon);
export const Globe = icon(GlobeIcon);
export const Heart = icon(HeartIcon);
export const History = icon(ClockCounterClockwiseIcon);
export const House = icon(HouseSimpleIcon);
export const Inbox = icon(TrayIcon);
export const Laptop = icon(LaptopIcon);
export const Link2 = icon(LinkIcon);
export const LogOut = icon(SignOutIcon);
export const MailOpen = icon(EnvelopeOpenIcon);
export const MapPin = icon(MapPinIcon);
export const Maximize2 = icon(ArrowsOutSimpleIcon);
export const MessageCircle = icon(ChatCircleIcon);
export const MessageCircleMore = icon(ChatCircleDotsIcon);
export const Minimize2 = icon(ArrowsInSimpleIcon);
export const Monitor = icon(DesktopIcon);
export const Pencil = icon(PencilIcon);
export const Phone = icon(PhoneIcon);
export const Plus = icon(PlusIcon);
export const RotateCcw = icon(ArrowCounterClockwiseIcon);
export const Search = icon(MagnifyingGlassIcon);
export const SearchX = icon(MagnifyingGlassMinusIcon);
export const Send = icon(PaperPlaneTiltIcon);
export const SlidersHorizontal = icon(SlidersHorizontalIcon);
export const Trash2 = icon(TrashIcon);
export const TriangleAlert = icon(WarningIcon);
export const Undo2 = icon(ArrowUUpLeftIcon);
export const UserRound = icon(UserIcon);
export const UsersRound = icon(UsersIcon);
export const X = icon(XIcon);
