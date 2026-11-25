const ROOTS = {
  AUTH: '/auth',
  MASTER: '/master',
  ADMIN: '/admin',
  TEACHER: '/teacher',
  STUDENT: '/student',
};

// ----------------------------------------------------------------------

export const paths = {
  account: { access: '/account/access', apps: '/account/apps' },
  legal: {
    privacyPolicy: '/privacy-policy',
    termsOfService: '/terms-of-service',
    serviceAgreement: '/service-agreement',
  },
  page403: '/error/403',
  page404: '/error/404',
  page500: '/error/500',
  licenseExpired: '/license-expired',
  components: '/components',
  docs: 'https://docs.minimals.cc/',
  apps: {
    worksheetAi: '/apps/worksheet-ai',
    chatAi: '/apps/chat-ai',
  },
  // AUTH
  auth: {
    jwt: {
      signIn: `${ROOTS.AUTH}/jwt/sign-in`,
      signUp: `${ROOTS.AUTH}/jwt/sign-up`,
      changePassword: `${ROOTS.AUTH}/jwt/change-password`,
      acceptLegal: `${ROOTS.AUTH}/jwt/accept-legal`,
    },
    googleCallback: `${ROOTS.AUTH}/google/callback`,
  },
  // STUDENT
  student: {
    root: ROOTS.STUDENT,
    profile: `${ROOTS.STUDENT}/profile`,
    classroom: `${ROOTS.STUDENT}/classroom`,
    subjects: `${ROOTS.STUDENT}/subjects`,
    timetable: `${ROOTS.STUDENT}/timetable`,
    subjectDetails: (teacherAssignmentId: string) =>
      `${ROOTS.STUDENT}/subjects/${teacherAssignmentId}`,
    assignments: `${ROOTS.STUDENT}/assignments`,
    quiz: (assignmentId: string) => `${ROOTS.STUDENT}/assignments/${assignmentId}/quiz`,
    attendance: `${ROOTS.STUDENT}/attendance`,
    qr: `${ROOTS.STUDENT}/qr`,
  },
  // TEACHER
  teacher: {
    root: ROOTS.TEACHER,
    school: `${ROOTS.TEACHER}/school`,
    profile: `${ROOTS.TEACHER}/profile`,
    guide: `${ROOTS.TEACHER}/guide`,
    announcements: `${ROOTS.TEACHER}/announcements`,
    assignments: `${ROOTS.TEACHER}/assignments`,
    students: `${ROOTS.TEACHER}/students`,
    attendanceHistory: `${ROOTS.TEACHER}/students/attendance-history`,
    attendanceScan: `${ROOTS.TEACHER}/attendance-scan`,
    attendanceScanSession: (id: string) => `${ROOTS.TEACHER}/attendance-scan/session/${id}`,
    dutyRoster: `${ROOTS.TEACHER}/duty-roster`,
    dutyOperation: (scheduleId: string) => `${ROOTS.TEACHER}/duty-roster/${scheduleId}`,
    workAttendance: `${ROOTS.TEACHER}/work-attendance`,
    assignmentAttendanceHistory: (id: string) =>
      `${ROOTS.TEACHER}/assignments/${id}/attendance-history`,
    assignmentDetail: (id: string) => `${ROOTS.TEACHER}/assignments/${id}`,
    assignmentNew: (id: string) => `${ROOTS.TEACHER}/assignments/${id}/new`,
    quizNew: (id: string) => `${ROOTS.TEACHER}/assignments/${id}/quiz/new`,
    gradebook: (assignmentId: string) => `${ROOTS.TEACHER}/gradebook/${assignmentId}`,
    lessonPlans: {
      root: `${ROOTS.TEACHER}/lesson-plans`,
      new: `${ROOTS.TEACHER}/lesson-plans/new`,
      templates: `${ROOTS.TEACHER}/lesson-plans/templates`,
      templateNew: `${ROOTS.TEACHER}/lesson-plans/templates/new`,
      templateEdit: (id: string) => `${ROOTS.TEACHER}/lesson-plans/templates/${id}/edit`,
      templateLibrary: `${ROOTS.TEACHER}/lesson-plans/template-library`,
      templateLibraryNew: `${ROOTS.TEACHER}/lesson-plans/template-library/new`,
      templateLibraryEdit: (id: string) =>
        `${ROOTS.TEACHER}/lesson-plans/template-library/${id}/edit`,
      edit: (id: string) => `${ROOTS.TEACHER}/lesson-plans/${id}/edit`,
    },
    lessonPlanReviews: `${ROOTS.TEACHER}/lesson-plan-reviews`,
    subjectRoot: `${ROOTS.TEACHER}/subject`,
    subjectNew: `${ROOTS.TEACHER}/subject/new`,
    subjectEdit: (id: string) => `${ROOTS.TEACHER}/subject/${id}/edit`,
    classroomNew: `${ROOTS.TEACHER}/classroom/new`,
    enrollmentNew: `${ROOTS.TEACHER}/enrollment/new`,
    timetable: `${ROOTS.TEACHER}/timetable`,
    department: `${ROOTS.TEACHER}/department`,
    departmentMember: (id: string) => `${ROOTS.TEACHER}/department/member/${id}`,
    scheduleBuilder: `${ROOTS.TEACHER}/schedule-builder`,
    scheduleSubmission: (classroomId: string, semesterId: string) =>
      `${ROOTS.TEACHER}/schedule-builder/${classroomId}/${semesterId}/sign`,
    scheduleSubmissions: `${ROOTS.TEACHER}/schedule-submissions`,
    scheduleSubmissionDetail: (id: string) => `${ROOTS.TEACHER}/schedule-submissions/${id}`,
    scheduleApprovals: `${ROOTS.TEACHER}/schedule-approvals`,
    scheduleApprovalDetail: (id: string) => `${ROOTS.TEACHER}/schedule-approvals/${id}`,
    gradeReviews: `${ROOTS.TEACHER}/grade-reviews`,
    gradeReviewGrade: (gradeLevel: string) =>
      `${ROOTS.TEACHER}/grade-reviews/grade/${encodeURIComponent(gradeLevel)}`,
    gradeReviewDetail: (id: string) => `${ROOTS.TEACHER}/grade-reviews/${id}`,
    gradeResults: `${ROOTS.TEACHER}/grade-results`,
    gradeResultClassroom: (classroomId: string, semesterId: string) =>
      `${ROOTS.TEACHER}/grade-results/classroom/${classroomId}/${semesterId}`,
    gradeResultDetail: (id: string) => `${ROOTS.TEACHER}/grade-results/${id}`,
    inventory: `${ROOTS.TEACHER}/inventory`,
    inventoryMasterData: {
      locations: `${ROOTS.TEACHER}/master-data/inventory-locations`,
      items: `${ROOTS.TEACHER}/master-data/inventory-items`,
      categories: `${ROOTS.TEACHER}/master-data/inventory-categories`,
      units: `${ROOTS.TEACHER}/master-data/inventory-units`,
    },
    documents: {
      root: `${ROOTS.TEACHER}/documents`,
      my: `${ROOTS.TEACHER}/documents/my`,
      externalCorrespondence: `${ROOTS.TEACHER}/documents/external-correspondence`,
      work: `${ROOTS.TEACHER}/documents/work`,
      reserve: `${ROOTS.TEACHER}/documents/reserve`,
      templates: `${ROOTS.TEACHER}/documents/templates`,
      workflowGuide: `${ROOTS.TEACHER}/documents/workflow-guide`,
      pp5: `${ROOTS.TEACHER}/documents/pp5`,
      detail: (slug: string) => `${ROOTS.TEACHER}/documents/${slug}`,
    },
    departmentAcademicYear: {
      root: `${ROOTS.TEACHER}/department-work/academic-year`,
      semester: (id: string) => `${ROOTS.TEACHER}/department-work/academic-year/${id}/semester`,
    },
    departmentClassroom: `${ROOTS.TEACHER}/department-work/classroom`,
    departmentSubject: `${ROOTS.TEACHER}/department-work/subject`,
    departmentEnrollment: {
      root: `${ROOTS.TEACHER}/department-work/enrollment`,
      classroom: (id: string) => `${ROOTS.TEACHER}/department-work/enrollment/classroom/${id}`,
    },
    departmentAnnouncements: `${ROOTS.TEACHER}/department-work/announcements`,
    departmentStudent: `${ROOTS.TEACHER}/department-work/student`,
    departmentStaff: {
      root: `${ROOTS.TEACHER}/department-work/user`,
      teaching: (id: string) => `${ROOTS.TEACHER}/department-work/user/${id}/teaching`,
    },
  },
  // MASTER ADMIN
  master: {
    root: ROOTS.MASTER,
    systemFlow: `${ROOTS.MASTER}/system-flow`,
    systemQuality: `${ROOTS.MASTER}/system-quality`,
    uiSettings: `${ROOTS.MASTER}/ui-settings`,
    emailSettings: `${ROOTS.MASTER}/email-settings`,
    apps: `${ROOTS.MASTER}/apps`,
    marketplaceCustomers: `${ROOTS.MASTER}/marketplace-customers`,
    salesDocuments: `${ROOTS.MASTER}/sales-documents`,
    salesCustomers: `${ROOTS.MASTER}/sales-documents/customers`,
    salesSellers: `${ROOTS.MASTER}/sales-documents/sellers`,
    salesDocumentsByKind: (kind: string) =>
      `${ROOTS.MASTER}/sales-documents/${kind.replaceAll('_', '-')}`,
    salesDocumentNew: (kind?: string) =>
      kind
        ? `${ROOTS.MASTER}/sales-documents/${kind.replaceAll('_', '-')}/new`
        : `${ROOTS.MASTER}/sales-documents/new`,
    salesDocumentEdit: (id: string, kind?: string) =>
      kind
        ? `${ROOTS.MASTER}/sales-documents/${kind.replaceAll('_', '-')}/edit/${encodeURIComponent(id)}`
        : `${ROOTS.MASTER}/sales-documents/edit/${encodeURIComponent(id)}`,
    school: {
      root: `${ROOTS.MASTER}/school`,
      new: `${ROOTS.MASTER}/school/new`,
      edit: (id: string) => `${ROOTS.MASTER}/school/new?edit=${encodeURIComponent(id)}`,
      subscription: (id: string) => `${ROOTS.MASTER}/school/${id}/subscription`,
    },
    schoolAdmin: {
      root: `${ROOTS.MASTER}/school-admin`,
      new: `${ROOTS.MASTER}/school-admin/new`,
    },
    subscriptionPlan: {
      root: `${ROOTS.MASTER}/subscription-plan`,
      new: `${ROOTS.MASTER}/subscription-plan/new`,
    },
  },
  // SCHOOL ADMIN
  admin: {
    root: ROOTS.ADMIN,
    licenses: `${ROOTS.ADMIN}/licenses`,
    school: `${ROOTS.ADMIN}/school`,
    guide: `${ROOTS.ADMIN}/guide`,
    announcements: `${ROOTS.ADMIN}/announcements`,
    lineNotifications: `${ROOTS.ADMIN}/line-notifications`,
    schoolHolidays: `${ROOTS.ADMIN}/school-holidays`,
    schoolTimeSettings: `${ROOTS.ADMIN}/school-time-settings`,
    dutyRoster: `${ROOTS.ADMIN}/duty-roster`,
    workAttendance: `${ROOTS.ADMIN}/work-attendance`,
    accessPermissions: `${ROOTS.ADMIN}/access-permissions`,
    masterData: {
      externalOrganizations: `${ROOTS.ADMIN}/master-data/external-organizations`,
      documentDirectiveTypes: `${ROOTS.ADMIN}/master-data/document-directive-types`,
      documentSignatureRoles: `${ROOTS.ADMIN}/master-data/document-signature-roles`,
      documentContactGroups: `${ROOTS.ADMIN}/master-data/document-contact-groups`,
      documentTypes: `${ROOTS.ADMIN}/master-data/document-types`,
      inventoryLocations: `${ROOTS.ADMIN}/master-data/inventory-locations`,
      inventoryItems: `${ROOTS.ADMIN}/master-data/inventory-items`,
      inventoryCategories: `${ROOTS.ADMIN}/master-data/inventory-categories`,
      inventoryUnits: `${ROOTS.ADMIN}/master-data/inventory-units`,
      staffTypes: `${ROOTS.ADMIN}/master-data/staff-types`,
      prefixes: `${ROOTS.ADMIN}/master-data/prefixes`,
      positions: `${ROOTS.ADMIN}/master-data/positions`,
      academicRanks: `${ROOTS.ADMIN}/master-data/academic-ranks`,
      employmentStatuses: `${ROOTS.ADMIN}/master-data/employment-statuses`,
      learningAreas: `${ROOTS.ADMIN}/master-data/learning-areas`,
      subjectTypes: `${ROOTS.ADMIN}/master-data/subject-types`,
      educationStages: `${ROOTS.ADMIN}/master-data/education-stages`,
      gradeLevels: `${ROOTS.ADMIN}/master-data/grade-levels`,
      activityTypes: `${ROOTS.ADMIN}/master-data/activity-types`,
    },
    user: {
      root: `${ROOTS.ADMIN}/user`,
      new: `${ROOTS.ADMIN}/user/new`,
      edit: (id: string) => `${ROOTS.ADMIN}/user/${id}/edit`,
      teaching: (id: string) => `${ROOTS.ADMIN}/user/${id}/teaching`,
    },
    department: {
      root: `${ROOTS.ADMIN}/department`,
      detail: (id: string) => `${ROOTS.ADMIN}/department/${id}`,
      /** @deprecated Use `admin.accessPermissions`. Kept for old links. */
      permissions: `${ROOTS.ADMIN}/department-permissions`,
    },
    student: {
      root: `${ROOTS.ADMIN}/student`,
      list: `${ROOTS.ADMIN}/student/list`,
      importData: `${ROOTS.ADMIN}/student/import`,
    },
    academicYear: {
      root: `${ROOTS.ADMIN}/academic-year`,
    },
    classroom: {
      root: `${ROOTS.ADMIN}/classroom`,
    },
    subject: {
      root: `${ROOTS.ADMIN}/subject`,
      new: `${ROOTS.ADMIN}/subject/new`,
      edit: (id: string) => `${ROOTS.ADMIN}/subject/${id}/edit`,
    },
    teacherAssignment: {
      root: `${ROOTS.ADMIN}/teacher-assignment`,
      detail: (id: string) => `${ROOTS.ADMIN}/teacher-assignment/${id}`,
      assignmentNew: (id: string) => `${ROOTS.ADMIN}/teacher-assignment/${id}/new`,
      quizNew: (id: string) => `${ROOTS.ADMIN}/teacher-assignment/${id}/quiz/new`,
    },
    gradebook: (assignmentId: string) => `${ROOTS.ADMIN}/gradebook/${assignmentId}`,
    lessonPlanReviews: `${ROOTS.ADMIN}/lesson-plan-reviews`,
    scheduleBuilder: `${ROOTS.ADMIN}/schedule-builder`,
    scheduleSubmission: (classroomId: string, semesterId: string) =>
      `${ROOTS.ADMIN}/schedule-builder/${classroomId}/${semesterId}/sign`,
    scheduleSubmissions: `${ROOTS.ADMIN}/schedule-submissions`,
    scheduleSubmissionDetail: (id: string) => `${ROOTS.ADMIN}/schedule-submissions/${id}`,
    scheduleApprovals: `${ROOTS.ADMIN}/schedule-approvals`,
    scheduleApprovalDetail: (id: string) => `${ROOTS.ADMIN}/schedule-approvals/${id}`,
    gradeReviews: `${ROOTS.ADMIN}/grade-reviews`,
    gradeReviewGrade: (gradeLevel: string) =>
      `${ROOTS.ADMIN}/grade-reviews/grade/${encodeURIComponent(gradeLevel)}`,
    gradeReviewDetail: (id: string) => `${ROOTS.ADMIN}/grade-reviews/${id}`,
    gradeResults: `${ROOTS.ADMIN}/grade-results`,
    gradeResultClassroom: (classroomId: string, semesterId: string) =>
      `${ROOTS.ADMIN}/grade-results/classroom/${classroomId}/${semesterId}`,
    gradeResultDetail: (id: string) => `${ROOTS.ADMIN}/grade-results/${id}`,
    inventory: `${ROOTS.ADMIN}/inventory`,
    documents: {
      root: `${ROOTS.ADMIN}/documents`,
      my: `${ROOTS.ADMIN}/documents/my`,
      externalCorrespondence: `${ROOTS.ADMIN}/documents/external-correspondence`,
      work: `${ROOTS.ADMIN}/documents/work`,
      reserve: `${ROOTS.ADMIN}/documents/reserve`,
      templates: `${ROOTS.ADMIN}/documents/templates`,
      workflowGuide: `${ROOTS.ADMIN}/documents/workflow-guide`,
      pp5: `${ROOTS.ADMIN}/documents/pp5`,
      detail: (slug: string) => `${ROOTS.ADMIN}/documents/${slug}`,
    },
    enrollment: {
      root: `${ROOTS.ADMIN}/enrollment`,
      classroom: (id: string) => `${ROOTS.ADMIN}/enrollment/classroom/${id}`,
    },
  },
};
