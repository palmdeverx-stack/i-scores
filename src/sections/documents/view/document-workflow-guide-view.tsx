'use client';

import type { DocumentTypeItem, DocumentApprovalRoute } from 'src/lib/document-types';

import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Step from '@mui/material/Step';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import Button from '@mui/material/Button';
import Stepper from '@mui/material/Stepper';
import TableRow from '@mui/material/TableRow';
import Skeleton from '@mui/material/Skeleton';
import StepLabel from '@mui/material/StepLabel';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableBody from '@mui/material/TableBody';
import Typography from '@mui/material/Typography';
import TableContainer from '@mui/material/TableContainer';

import { DOCUMENT_SIGNATURE_ROLES_QUERY_KEY } from 'src/lib/document-signature-roles';

import { listDocumentSignatureRoleOptions } from 'src/sections/document-master/document-signature-role-actions';

import { useAuthContext } from 'src/auth/hooks';

import { DOCUMENT_ISSUE_STATUSES } from '../document-issue-status';

type GuideDocumentType = Pick<DocumentTypeItem, 'id' | 'name' | 'description'>;

const NUMBERING_GUIDE = [
  ['หนังสือรับภายนอก', 'เมื่อลงทะเบียนรับ', 'ธุรการ'],
  ['หนังสือส่งภายนอก', 'เมื่อพร้อมออกฉบับจริง ก่อนจัดส่ง', 'ธุรการ'],
  [
    'หนังสือภายใน / บันทึกข้อความ',
    'ตามจังหวะออกเลขที่ตั้งไว้ในประเภทเอกสาร',
    'ผู้ได้รับสิทธิ์ออกเลข',
  ],
  ['หนังสือเวียนภายใน', 'ก่อนแจ้งเวียน', 'ธุรการ'],
  ['คำสั่งโรงเรียน', 'เมื่อพร้อมออกคำสั่งอย่างเป็นทางการ', 'ธุรการ'],
  ['ประกาศโรงเรียน', 'ก่อนเผยแพร่ หากกำหนดให้มีเลข', 'ธุรการ'],
  ['รายงานการประชุม', 'กำหนดเลขครั้งที่ประชุม', 'เลขานุการ'],
] as const;

const CIRCULAR_STEPS = [
  'ครูหรือเจ้าหน้าที่จัดทำหนังสือและแนบไฟล์ที่เกี่ยวข้อง',
  'เสนอหัวหน้าฝ่ายตรวจสอบและส่งต่อ',
  'เสนอผู้บริหารพิจารณาอนุมัติ',
  'ธุรการลงทะเบียนหนังสือ',
  'ธุรการกำหนดผู้รับและเวียนหนังสือ',
  'ผู้รับอ่านและยืนยันการรับทราบ',
  'ธุรการติดตามการรับทราบและจัดเก็บหนังสือ',
];

type InternalRoute = Pick<DocumentApprovalRoute, 'numbering' | 'numberingTiming' | 'destination'>;

const INTERNAL_DESTINATIONS: Record<InternalRoute['destination'], string> = {
  manual: 'กำหนดผู้รับหรือดำเนินการต่อจากรายการงาน',
  close: 'ปิดเรื่องและแจ้งผู้จัดทำ',
  author: 'ส่งคืนผู้จัดทำ',
  department: 'ส่งให้ฝ่ายหรือส่วนงานที่ตั้งไว้',
  person: 'ส่งให้ผู้รับผิดชอบที่ตั้งไว้',
};

function InternalDocumentFlow({ route }: { route: InternalRoute | null }) {
  const [activeStep, setActiveStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const timing =
    route?.numbering === 'issue' || route?.numbering === 'department'
      ? (route.numberingTiming ?? 'after_approval')
      : null;
  const numbering =
    route?.numbering === 'department' ? 'ออกเลขตามหน่วยงานเจ้าของเรื่อง' : 'ออกเลขกลาง';
  const destination = route?.destination ?? 'manual';
  const steps = [
    'จัดทำหนังสือภายใน เลือกหน่วยงานเจ้าของเรื่องและบันทึกฉบับร่าง',
    timing === 'after_proposal'
      ? 'ระบุหัวข้อเสนอพิจารณา เลือกผู้ตรวจสอบ แล้วกด “ส่งดำเนินการ”'
      : 'กำหนดผู้ลงนามหรือผู้พิจารณา แล้วกด “ส่งดำเนินการ”',
    ...(timing === 'after_proposal' ? ['ผู้พิจารณาตรวจสอบและอนุมัติให้ดำเนินการต่อ'] : []),
    ...(timing === 'before_signing' || timing === 'after_proposal' ? [numbering] : []),
    'ผู้ลงนามที่ได้รับมอบหมายลงนาม',
    ...(timing === 'after_signing' ? [numbering] : []),
    ...(timing !== 'after_proposal' && timing !== 'after_signing'
      ? ['พิจารณาหรืออนุมัติตามงานที่ได้รับ']
      : []),
    ...(timing === 'after_approval' ? [numbering] : []),
    timing === 'after_proposal' && destination === 'manual'
      ? 'ลงนามครบแล้ว ระบบปรับสถานะเป็นพร้อมใช้งาน'
      : INTERNAL_DESTINATIONS[destination],
  ];
  const lastStep = steps.length - 1;

  useEffect(() => {
    if (!playing) return undefined;

    const timer = window.setTimeout(() => {
      const next = activeStep + 1;
      setActiveStep(next);
      if (next === lastStep) setPlaying(false);
    }, 1600);
    return () => window.clearTimeout(timer);
  }, [activeStep, lastStep, playing]);

  return (
    <Stack spacing={2} sx={{ mt: 2, pt: 2, borderTop: 1, borderColor: 'divider' }}>
      <Typography component="h4" variant="subtitle2">
        เส้นทางหนังสือภายในตามการตั้งค่าปัจจุบัน
      </Typography>
      <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
        <Button
          size="small"
          variant="contained"
          onClick={() => {
            if (activeStep === lastStep) setActiveStep(0);
            setPlaying(!playing);
          }}
        >
          {playing ? 'พัก' : activeStep === lastStep ? 'เล่นใหม่' : 'เล่นขั้นตอน'}
        </Button>
        <Button
          size="small"
          disabled={activeStep === 0}
          onClick={() => {
            setPlaying(false);
            setActiveStep(activeStep - 1);
          }}
        >
          ย้อนขั้นตอน
        </Button>
        <Button
          size="small"
          disabled={activeStep === lastStep}
          onClick={() => {
            setPlaying(false);
            setActiveStep(activeStep + 1);
          }}
        >
          ขั้นตอนถัดไป
        </Button>
      </Stack>
      <Stepper
        orientation="vertical"
        activeStep={activeStep}
        sx={{
          '& .MuiStepLabel-label.Mui-active': { color: 'primary.main' },
          '& .MuiStepConnector-root.Mui-active .MuiStepConnector-line, & .MuiStepConnector-root.Mui-completed .MuiStepConnector-line':
            { borderColor: 'primary.main' },
        }}
      >
        {steps.map((step, index) => (
          <Step key={step} aria-current={activeStep === index ? 'step' : undefined}>
            <StepLabel>{step}</StepLabel>
          </Step>
        ))}
      </Stepper>
      <Typography variant="body2" color="text.secondary">
        หากถูกส่งกลับ ให้แก้ไขฉบับร่างแล้วส่งใหม่ ผลไม่อนุมัติให้ตรวจเหตุผลในรายการงาน
      </Typography>
      {timing !== 'after_proposal' && (
        <Typography variant="body2" color="text.secondary">
          หากลงนามด้วยตนเองก่อนส่ง ให้ระบุหัวข้อกับผู้พิจารณา
          {timing === 'before_signing' && ' และออกเลขก่อนลงนาม'}
        </Typography>
      )}
      <Typography variant="body2" color="text.secondary">
        ตัวอย่างนี้แสดงกรณีที่ดำเนินการผ่านแต่ละขั้นตอน
      </Typography>
    </Stack>
  );
}

const DIRECTIVE_ACTIONS = [
  ['รับทราบ', 'บันทึกการรับทราบและปิดงานของผู้รับ', 'จบที่ผู้รับ'],
  ['ให้ความเห็น', 'บันทึกความคิดเห็นประกอบหนังสือ', 'ผู้พิจารณาลำดับถัดไป หากกำหนดไว้'],
  ['เห็นชอบ', 'บันทึกผลว่าผ่านขั้นตอนการพิจารณาปัจจุบัน', 'ผู้พิจารณาลำดับถัดไป'],
  ['ไม่เห็นชอบ', 'บันทึกเหตุผลและผลการพิจารณา', 'ผู้มีอำนาจพิจารณาหรือเจ้าของเรื่อง'],
  ['อนุมัติ', 'บันทึกผลอนุมัติอย่างเป็นทางการ', 'เจ้าของเรื่องหรือผู้ดำเนินการ'],
  ['ไม่อนุมัติ', 'บันทึกเหตุผลและยุติกระบวนการขออนุมัติ', 'เจ้าของเรื่อง'],
  ['อนุญาต', 'บันทึกผลการอนุญาต', 'ผู้ขออนุญาต'],
  ['ไม่อนุญาต', 'บันทึกเหตุผลการไม่อนุญาต', 'ผู้ขออนุญาต'],
  ['สั่งการ', 'บันทึกข้อสั่งการและสร้างงานดำเนินการ', 'ผู้รับคำสั่ง'],
  ['มอบหมาย', 'กำหนดผู้รับผิดชอบและสร้างงานให้ผู้รับ', 'บุคคลหรือฝ่ายที่เลือก'],
  ['ส่งต่อ', 'ส่งหนังสือให้ผู้เกี่ยวข้อง', 'ผู้รับที่เลือก'],
  [
    'แจ้งเวียน',
    'ส่งหนังสือให้ผู้รับหลายคนและติดตามการรับทราบรายคน',
    'บุคคล กลุ่ม หรือทั้งโรงเรียนตามสิทธิ์',
  ],
  [
    'ส่งกลับแก้ไข',
    'บันทึกเหตุผลและเปิดงานให้เจ้าของจัดทำฉบับแก้ไข โดยเก็บประวัติฉบับก่อนหน้า',
    'เจ้าของเรื่อง',
  ],
  ['ขอข้อมูลเพิ่มเติม', 'สร้างงานขอข้อมูลและพักการพิจารณาจนได้รับคำตอบ', 'ผู้ให้ข้อมูลที่เลือก'],
  ['เก็บเรื่อง', 'ปิดเรื่องและจัดเก็บเมื่อไม่มีงานค้าง', 'คลังเอกสาร'],
] as const;

async function listGuideDocumentTypes(signal: AbortSignal): Promise<{
  items: GuideDocumentType[];
  internalRoute?: InternalRoute | null;
}> {
  const response = await fetch('/api/documents/types?view=workflow-guide', {
    signal,
    cache: 'no-store',
  });
  if (!response.ok) throw new Error('ไม่สามารถโหลดประเภทเอกสารได้');
  return response.json();
}

export function DocumentWorkflowGuideView() {
  const { user } = useAuthContext();
  const schoolId = user?.school_id;
  const roles = useQuery({
    queryKey: [DOCUMENT_SIGNATURE_ROLES_QUERY_KEY, schoolId, 'options'],
    queryFn: ({ signal }) => listDocumentSignatureRoleOptions(signal),
    enabled: Boolean(schoolId),
  });
  const {
    data: guide,
    isPending,
    isError,
  } = useQuery({
    queryKey: ['document-workflow-guide-types', schoolId],
    queryFn: ({ signal }) => listGuideDocumentTypes(signal),
    enabled: Boolean(schoolId),
  });
  const types = guide?.items ?? [];

  return (
    <>
      <Typography component="h1" variant="h3" sx={{ mb: 3 }}>
        คู่มือขั้นตอนงานเอกสาร
      </Typography>

      <Stack spacing={3}>
        <Box component="section" aria-labelledby="document-guide-numbering">
          <Typography id="document-guide-numbering" component="h2" variant="h6" sx={{ mb: 1 }}>
            การออกเลขหนังสือในโรงเรียน
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
            ในฟอร์มเอกสาร ให้เปิด “รันเลขที่เอกสารเมื่อบันทึก” เมื่อต้องการออกเลขจริง
            ตารางนี้แสดงจังหวะออกเลขและผู้รับผิดชอบตามประเภทเอกสาร
          </Typography>
          <TableContainer component={Card} variant="outlined">
            <Table size="small" aria-labelledby="document-guide-numbering" sx={{ minWidth: 560 }}>
              <TableHead>
                <TableRow>
                  <TableCell>ประเภทเอกสาร</TableCell>
                  <TableCell>จังหวะออกเลขที่แนะนำ</TableCell>
                  <TableCell>ผู้ดำเนินการ</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {NUMBERING_GUIDE.map(([type, timing, owner]) => (
                  <TableRow key={type}>
                    <TableCell component="th" scope="row">
                      {type}
                    </TableCell>
                    <TableCell>{timing}</TableCell>
                    <TableCell>{owner}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Box>
        <Box component="section" aria-labelledby="document-guide-numbering-status">
          <Typography
            id="document-guide-numbering-status"
            component="h2"
            variant="h6"
            sx={{ mb: 1 }}
          >
            สถานะการออกเลขในระบบ
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
            สถานะ “รอออกเลข” แสดงในฟอร์มหลังเปิดสวิตช์และก่อนบันทึก
          </Typography>
          <TableContainer component={Card} variant="outlined">
            <Table size="small" aria-labelledby="document-guide-numbering-status">
              <TableHead>
                <TableRow>
                  <TableCell>รหัสสถานะ</TableCell>
                  <TableCell>ชื่อสถานะ</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {Object.entries(DOCUMENT_ISSUE_STATUSES).map(([code, label]) => (
                  <TableRow key={code}>
                    <TableCell component="th" scope="row">
                      <code>{code}</code>
                    </TableCell>
                    <TableCell>{label}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Box>
        <Box component="section" aria-labelledby="document-guide-directives">
          <Stack spacing={1.5}>
            <Typography id="document-guide-directives" component="h2" variant="h6">
              การเกษียนและสั่งการหนังสือ
            </Typography>
            <TableContainer component={Card} variant="outlined">
              <Table size="small" aria-label="ประเภทการเกษียนและการส่งต่อ">
                <TableHead>
                  <TableRow>
                    <TableCell>ประเภทการเกษียน</TableCell>
                    <TableCell>การทำงานของระบบ</TableCell>
                    <TableCell>ส่งหนังสือไปที่</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {DIRECTIVE_ACTIONS.map(([action, behavior, recipient]) => (
                    <TableRow key={action}>
                      <TableCell component="th" scope="row">
                        {action}
                      </TableCell>
                      <TableCell>{behavior}</TableCell>
                      <TableCell>{recipient}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
            <Typography component="h3" variant="subtitle2">
              แนวทางตั้งกติกาตามโรงเรียน
            </Typography>
            <Typography variant="body2" color="text.secondary">
              กำหนดประเภทหนังสือ ขั้นปัจจุบัน หน้าที่ที่ใช้คำสั่งได้ ผลของคำสั่ง ผู้รับปลายทาง
              และข้อมูลที่ต้องกรอก เช่น เหตุผลหรือกำหนดส่ง
            </Typography>
            <Typography variant="body2" color="text.secondary">
              ตัวอย่าง เมื่อหัวหน้าฝ่ายกด “เห็นชอบ”
              โรงเรียนกำหนดให้ส่งต่อรองผู้อำนวยการหรือผู้อำนวยการได้ เมื่อกด “ส่งกลับแก้ไข”
              ให้ระบุเหตุผลแล้วส่งคืนเจ้าของเรื่อง
              เรื่องที่เริ่มส่งแล้วใช้กติกาเวอร์ชันที่บันทึกไว้เมื่อเริ่มเรื่อง
            </Typography>
          </Stack>
        </Box>
        <Box component="section" aria-labelledby="document-guide-signature-roles">
          <Typography
            id="document-guide-signature-roles"
            component="h2"
            variant="h6"
            sx={{ mb: 1.5 }}
          >
            หน้าที่ในการลงนาม
          </Typography>
          {roles.isPending && <Skeleton variant="rounded" height={80} />}

          <Box
            sx={{
              display: 'grid',
              gap: 1.5,
              gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' },
            }}
          >
            {roles.data?.map((role) => (
              <Card key={role.id} variant="outlined" sx={{ p: 2 }}>
                <Typography component="h3" variant="subtitle2">
                  {role.name}
                </Typography>
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ mt: 0.5, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}
                >
                  {role.description || 'ยังไม่มีรายละเอียดสำหรับหน้าที่นี้'}
                </Typography>
              </Card>
            ))}
          </Box>
        </Box>
        <Box>
          <Typography component="h2" variant="h6" sx={{ mb: 1.5 }}>
            ประเภทเอกสารของโรงเรียน
          </Typography>
          {isPending && <Skeleton variant="rounded" height={80} />}
          {isError && <Alert severity="error">ไม่สามารถโหลดประเภทเอกสารได้</Alert>}
          {!isPending && !isError && !types.length && (
            <Alert severity="info">ยังไม่มีประเภทเอกสารที่เปิดใช้งาน</Alert>
          )}
          <Stack spacing={1.5}>
            {types.map((type) => (
              <Card key={type.id} variant="outlined" sx={{ p: 2.5 }}>
                <Typography component="h3" variant="subtitle1">
                  {type.name}
                </Typography>
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ mt: 0.5, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}
                >
                  {type.description || 'ยังไม่มีรายละเอียดสำหรับประเภทนี้'}
                </Typography>
                {type.name.trim() === 'หนังสือภายใน' && (
                  <InternalDocumentFlow
                    key={JSON.stringify(guide?.internalRoute ?? null)}
                    route={guide?.internalRoute ?? null}
                  />
                )}
                {type.name.trim() === 'หนังสือเวียนภายใน' && (
                  <Box sx={{ mt: 2, pt: 2, borderTop: 1, borderColor: 'divider' }}>
                    <Typography component="h4" variant="subtitle2">
                      ตัวอย่างขั้นตอน
                    </Typography>
                    <Box component="ol" sx={{ mt: 1, mb: 0, pl: 3, '& li + li': { mt: 1 } }}>
                      {CIRCULAR_STEPS.map((step) => (
                        <Typography key={step} component="li" variant="body2">
                          {step}
                        </Typography>
                      ))}
                    </Box>
                  </Box>
                )}
              </Card>
            ))}
          </Stack>
        </Box>
      </Stack>
    </>
  );
}
