import type { NavSectionProps } from 'src/components/nav-section';

import { paths } from 'src/routes/paths';

import {
  RiKey2Line,
  RiTeamLine,
  RiBook2Line,
  RiPulseLine,
  RiIdCardLine,
  RiSchoolLine,
  RiStairsLine,
  RiUserAddLine,
  RiCalendarLine,
  RiMessage2Line,
  RiUserStarLine,
  RiDashboardLine,
  RiFileChartLine,
  RiFileList3Line,
  RiMegaphoneLine,
  RiSettings3Line,
  RiFileSearchLine,
  RiFileHistoryLine,
  RiShieldCheckLine,
  RiPresentationLine,
  RiCalendarCheckLine,
  RiCalendarCloseLine,
  RiGraduationCapLine,
  RiOrganizationChart,
  RiCalendarScheduleLine,
} from 'src/components/remix-icon';

import { createDocumentNav } from './nav-config-documents';
import { createInventoryNav } from './nav-config-inventory';
import { organizeSchoolNavigation } from './organize-school-navigation';

// ----------------------------------------------------------------------

const ICONS = {
  dashboard: <RiDashboardLine />,
  school: <RiSchoolLine />,
  academicYear: <RiCalendarLine />,
  classroom: <RiPresentationLine />,
  subject: <RiBook2Line />,
  staff: <RiTeamLine />,
  student: <RiGraduationCapLine />,
  teacherAssignment: <RiUserStarLine />,
  enrollment: <RiUserAddLine />,
  lineNotifications: <RiMessage2Line />,
  announcements: <RiMegaphoneLine />,
  schoolHolidays: <RiCalendarCloseLine />,
  department: <RiOrganizationChart />,
  scheduleBuilder: <RiCalendarScheduleLine />,
  scheduleSubmissions: <RiFileHistoryLine />,
  scheduleApprovals: <RiCalendarCheckLine />,
  gradeReviews: <RiFileSearchLine />,
  gradeResults: <RiFileChartLine />,
  documents: <RiFileList3Line />,
  accessPermissions: <RiShieldCheckLine />,
  masterData: <RiSettings3Line />,
  staffTypes: <RiTeamLine />,
  positions: <RiIdCardLine />,
  academicRanks: <RiUserStarLine />,
  employmentStatuses: <RiPulseLine />,
  learningAreas: <RiBook2Line />,
  subjectTypes: <RiFileList3Line />,
  educationStages: <RiStairsLine />,
  licenses: <RiKey2Line />,
};

// ----------------------------------------------------------------------

/**
 * School admin navigation — manages everything within their own school.
 */
const rawNavData: NavSectionProps['data'] = [
  {
    subheader: 'ภาพรวม',
    items: [
      {
        title: 'หน้าหลัก',
        path: paths.admin.root,
        icon: ICONS.dashboard,
        requiresDepartmentPermission: 'dashboard.view',
      },
      {
        title: 'ประกาศ',
        path: paths.admin.announcements,
        icon: ICONS.announcements,
        requiresDepartmentPermission: 'announcements.manage',
      },
      {
        title: 'แจ้งเตือน LINE',
        path: paths.admin.lineNotifications,
        icon: ICONS.lineNotifications,
        featureKey: 'admin.line_notifications',
      },
      {
        title: 'วันหยุดโรงเรียน',
        path: paths.admin.schoolHolidays,
        icon: ICONS.schoolHolidays,
        requiresDepartmentPermission: 'announcements.manage',
      },
      {
        title: 'ตั้งเวลาเรียนและคาบ',
        path: paths.admin.schoolTimeSettings,
        icon: ICONS.scheduleBuilder,
      },
      {
        title: 'ข้อมูลโรงเรียน',
        path: paths.admin.school,
        icon: ICONS.school,
        featureKey: 'admin.school_profile',
        requiresDepartmentPermission: 'school_profile.view',
      },
      {
        title: 'License โรงเรียน',
        path: paths.admin.licenses,
        icon: ICONS.licenses,
      },
    ],
  },
  {
    subheader: 'โครงสร้างการเรียน',
    items: [
      {
        title: 'ปีการศึกษา',
        path: paths.admin.academicYear.root,
        icon: ICONS.academicYear,
        featureKey: 'admin.academic_years',
        requiresDepartmentPermission: 'academic_years.manage',
      },
      {
        title: 'ห้องเรียน',
        path: paths.admin.classroom.root,
        icon: ICONS.classroom,
        featureKey: 'admin.classrooms',
        requiresDepartmentPermission: 'classrooms.manage',
      },
      {
        title: 'วิชาและหลักสูตร',
        path: paths.admin.subject.root,
        icon: ICONS.subject,
        featureKey: 'admin.subjects',
        requiresDepartmentPermission: 'subjects.manage',
      },
      {
        title: 'ทะเบียนนักเรียน',
        path: paths.admin.enrollment.root,
        icon: ICONS.enrollment,
        featureKey: 'admin.enrollments',
        requiresDepartmentPermission: 'enrollments.manage',
      },
    ],
  },
  {
    subheader: 'ตารางสอน',
    items: [
      {
        title: 'ตรวจแผนการสอน',
        path: paths.admin.lessonPlanReviews,
        icon: ICONS.gradeReviews,
        featureKey: 'teacher.lesson_plans',
        requiresDepartmentPermission: 'lesson_plans.review',
      },
      {
        title: 'ครูประจำวิชา',
        path: paths.admin.teacherAssignment.root,
        icon: ICONS.teacherAssignment,
        featureKey: 'admin.teacher_assignments',
        requiresDepartmentPermission: 'schedule.manage',
      },
      {
        title: 'จัดตารางสอน',
        path: paths.admin.scheduleBuilder,
        icon: ICONS.scheduleBuilder,
        featureKey: 'academic.schedule_workflow',
        requiresDepartmentPermission: 'schedule.manage',
      },
      {
        title: 'สถานะการลงนามตารางสอน',
        path: paths.admin.scheduleSubmissions,
        icon: ICONS.scheduleSubmissions,
        featureKey: 'academic.schedule_workflow',
        requiresDepartmentPermission: 'schedule.manage',
      },
      {
        title: 'อนุมัติตารางสอน',
        path: paths.admin.scheduleApprovals,
        icon: ICONS.scheduleApprovals,
        featureKey: 'academic.schedule_workflow',
        requiresSchoolDirector: true,
      },
    ],
  },
  {
    subheader: 'ผลการเรียน',
    items: [
      {
        title: 'ตรวจสอบผลการเรียน',
        path: paths.admin.gradeReviews,
        icon: ICONS.gradeReviews,
        featureKey: 'academic.grade_workflow',
        requiresDepartmentPermission: 'grades.approve',
      },
      {
        title: 'ผลการเรียน',
        path: paths.admin.gradeResults,
        icon: ICONS.gradeResults,
        featureKey: 'academic.grade_workflow',
        requiresDepartmentPermission: 'grades.review',
      },
    ],
  },
  {
    subheader: 'งานงบประมาณ',
    items: [...createInventoryNav(paths.admin.inventory)],
  },
  {
    subheader: 'งานเอกสาร',
    items: createDocumentNav(paths.admin.documents),
  },
  {
    subheader: 'บุคลากรและนักเรียน',
    items: [
      {
        title: 'ครู/บุคลากร',
        path: paths.admin.user.root,
        icon: ICONS.staff,
        featureKey: 'admin.staff',
        requiresDepartmentPermission: 'staff.manage',
      },
      {
        title: 'เวลาปฏิบัติงานบุคลากร',
        path: paths.admin.workAttendance,
        icon: ICONS.scheduleApprovals,
      },
      {
        title: 'จัดตารางครูเวร',
        path: paths.admin.dutyRoster,
        icon: ICONS.scheduleBuilder,
      },
      {
        title: 'นักเรียน',
        path: paths.admin.student.root,
        icon: ICONS.student,
        featureKey: 'admin.students',
        requiresDepartmentPermission: 'students.manage',
        children: [
          {
            title: 'นำเข้าข้อมูล',
            path: paths.admin.student.importData,
            icon: ICONS.enrollment,
          },
          {
            title: 'ข้อมูลนักเรียน',
            path: paths.admin.student.list,
            icon: ICONS.documents,
          },
        ],
      },

      {
        title: 'จัดการฝ่าย',
        path: paths.admin.department.root,
        icon: ICONS.department,
        deepMatch: true,
        featureKey: 'admin.departments',
      },
      {
        title: 'สิทธิ์การใช้งาน',
        path: paths.admin.accessPermissions,
        icon: ICONS.accessPermissions,
        featureKey: 'admin.access_permissions',
      },
      {
        title: 'ข้อมูลหลักเอกสารธุรการ',
        path: paths.admin.masterData.documentTypes,
        icon: ICONS.masterData,
        allowedRoles: ['school_admin'],
        children: [
          {
            title: 'ประเภทเอกสาร',
            path: paths.admin.masterData.documentTypes,
          },
          {
            title: 'หน่วยงานภายนอก',
            path: paths.admin.masterData.externalOrganizations,
          },
          {
            title: 'หนังสือส่งออกเรียน',
            path: paths.admin.masterData.documentContactGroups,
          },
          {
            title: 'ประเภทการเกษียน / สั่งการ',
            path: paths.admin.masterData.documentDirectiveTypes,
          },
          {
            title: 'หน้าที่ในการลงนาม',
            path: paths.admin.masterData.documentSignatureRoles,
          },
        ],
      },
      {
        title: 'ข้อมูลหลัก',
        path: '#',
        icon: ICONS.masterData,
        children: [
          {
            title: 'ประเภทบุคลากร',
            path: paths.admin.masterData.staffTypes,
            icon: ICONS.staffTypes,
            featureKey: 'admin.staff_masters',
          },
          {
            title: 'คำนำหน้าชื่อ',
            path: paths.admin.masterData.prefixes,
            icon: ICONS.positions,
            featureKey: 'admin.staff_masters',
          },
          {
            title: 'ข้อมูลหลักพัสดุ',
            path: paths.admin.masterData.inventoryItems,
            icon: ICONS.documents,
            requiresDepartmentPermission: 'inventory.manage',
          },
          {
            title: 'หมวดหมู่พัสดุ',
            path: paths.admin.masterData.inventoryCategories,
            icon: ICONS.documents,
            requiresDepartmentPermission: 'inventory.manage',
          },
          {
            title: 'ที่จัดเก็บพัสดุ',
            path: paths.admin.masterData.inventoryLocations,
            icon: ICONS.documents,
            requiresDepartmentPermission: 'inventory.manage',
          },
          {
            title: 'หน่วยนับพัสดุ',
            path: paths.admin.masterData.inventoryUnits,
            icon: ICONS.documents,
            requiresDepartmentPermission: 'inventory.manage',
          },
          {
            title: 'ตำแหน่ง',
            path: paths.admin.masterData.positions,
            icon: ICONS.positions,
            featureKey: 'admin.staff_masters',
          },
          {
            title: 'วิทยฐานะ',
            path: paths.admin.masterData.academicRanks,
            icon: ICONS.academicRanks,
            featureKey: 'admin.staff_masters',
          },
          {
            title: 'สถานะปฏิบัติงาน',
            path: paths.admin.masterData.employmentStatuses,
            icon: ICONS.employmentStatuses,
            featureKey: 'admin.staff_masters',
          },
          {
            title: 'กลุ่มสาระการเรียนรู้',
            path: paths.admin.masterData.learningAreas,
            icon: ICONS.learningAreas,
            featureKey: 'admin.subjects',
            requiresDepartmentPermission: 'subjects.manage',
          },
          {
            title: 'ประเภทรายวิชา',
            path: paths.admin.masterData.subjectTypes,
            icon: ICONS.subjectTypes,
            featureKey: 'admin.subjects',
            requiresDepartmentPermission: 'subjects.manage',
          },
          {
            title: 'ช่วงชั้น',
            path: paths.admin.masterData.educationStages,
            icon: ICONS.educationStages,
            featureKey: 'admin.subjects',
            requiresDepartmentPermission: 'subjects.manage',
          },
          {
            title: 'ระดับชั้น',
            path: paths.admin.masterData.gradeLevels,
            icon: ICONS.educationStages,
            featureKey: 'admin.subjects',
            requiresDepartmentPermission: 'subjects.manage',
          },
          {
            title: 'ประเภทกิจกรรมผู้เรียน',
            path: paths.admin.masterData.activityTypes,
            icon: ICONS.subjectTypes,
            featureKey: 'admin.subjects',
            requiresDepartmentPermission: 'subjects.manage',
          },
        ],
      },
    ],
  },
];

export const navData = organizeSchoolNavigation(rawNavData, 'school_admin');
