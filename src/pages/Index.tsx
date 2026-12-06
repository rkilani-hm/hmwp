import { Routes, Route, Navigate } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { useAuth } from '@/contexts/AuthContext';
import Dashboard from './Dashboard';
import NewPermit from './NewPermit';
import NewRequest from './NewRequest';
import NewInternalRequest from './NewInternalRequest';
import EditPermit from './EditPermit';
import PermitsList from './PermitsList';
import PermitDetail from './PermitDetail';
import ApproverInbox from './ApproverInbox';
import ApproverOutbox from './ApproverOutbox';
import ApproversManagement from './admin/ApproversManagement';
import PendingApprovals from './admin/PendingApprovals';
import WorkTypesManagement from './admin/WorkTypesManagement';
import WorkLocationsManagement from './admin/WorkLocationsManagement';
import RolesManagement from './admin/RolesManagement';
import DepartmentsManagement from './admin/DepartmentsManagement';
import ApproverAudit from './admin/ApproverAudit';
import PermissionsManagement from './admin/PermissionsManagement';
import WorkflowBuilder from './admin/WorkflowBuilder';
import Reports from './admin/Reports';
import SLADashboard from './admin/SLADashboard';
import SLAConfiguration from './admin/SLAConfiguration';
import SharePointArchiveConfig from './admin/SharePointArchiveConfig';
import UserActivityLogs from './admin/UserActivityLogs';
import MyPerformance from './MyPerformance';
import ApproverPerformance from './admin/ApproverPerformance';
import TenantActivity from './admin/TenantActivity';
import ScanVerify from './ScanVerify';
import GenerateVapidKeys from './admin/GenerateVapidKeys';
import QRCodePoster from './admin/QRCodePoster';
import Settings from './Settings';
import UserManuals from './UserManuals';
import GatePassDashboard from './GatePassDashboard';
import NewGatePass from './NewGatePass';
import GatePassDetail from './GatePassDetail';
import GatePassApprovals from './GatePassApprovals';
import GatePassWorkflowConfig from './admin/GatePassWorkflowConfig';
import AdminDeletionAuditLog from './admin/AdminDeletionAuditLog';
import EmailDeliveryLog from './admin/EmailDeliveryLog';
import ContractorsManagement from './admin/ContractorsManagement';
import PermitAmendments from './admin/PermitAmendments';
import ApprovedPermitRecipients from './admin/ApprovedPermitRecipients';
import MyDelegations from './MyDelegations';
const Index = () => {
  const { roles, hasRole } = useAuth();
  
  // Get the primary role for navigation (do NOT hardcode approver roles)
  const getPrimaryRole = () => {
    if (roles.includes('admin')) return 'admin';
    if (roles.includes('helpdesk')) return 'helpdesk';

    // Prefer the first non-tenant role (e.g., customer_service, cr_coordinator, head_cr, etc.)
    const nonTenantRole = roles.find(r => r !== 'tenant');
    return nonTenantRole || 'tenant';
  };

  const currentRole = getPrimaryRole();
  const isAdmin = hasRole('admin');
  const isApprover = roles.some(r => r !== 'tenant');
  // Anyone who isn't a tenant-only user is Al Hamra staff and may raise internal requests.
  const isInternalStaff = isApprover;

  return (
    <AppLayout currentRole={currentRole}>
      <Routes>
        <Route index element={<Dashboard currentRole={currentRole} />} />
        <Route path="new-request" element={<NewRequest />} />
        {/* Internal team entry — internal work types / internal workflows. Tenant-only
            users are bounced; the RPC also refuses to hand them internal work types. */}
        <Route
          path="new-internal-request"
          element={isInternalStaff ? <NewInternalRequest /> : <Navigate to="/new-request" replace />}
        />
        <Route path="new-permit" element={<NewPermit />} />
        <Route path="permits" element={<PermitsList currentRole={currentRole} />} />
        <Route path="permits/:id" element={<PermitDetail currentRole={currentRole} />} />
        <Route path="permits/:id/edit" element={<EditPermit />} />
        <Route path="inbox" element={isApprover ? <ApproverInbox /> : <Navigate to="/" replace />} />
        <Route path="outbox" element={isApprover ? <ApproverOutbox /> : <Navigate to="/" replace />} />
        <Route path="approvals" element={<PermitsList currentRole={currentRole} />} />
        <Route path="close-permits" element={<PermitsList currentRole={currentRole} />} />
        <Route 
          path="approvers" 
          element={isAdmin ? <ApproversManagement /> : <Navigate to="/" replace />} 
        />
        <Route 
          path="work-types" 
          element={isAdmin ? <WorkTypesManagement /> : <Navigate to="/" replace />} 
        />
        <Route 
          path="work-locations" 
          element={isAdmin ? <WorkLocationsManagement /> : <Navigate to="/" replace />} 
        />
        <Route
          path="roles"
          element={isAdmin ? <RolesManagement /> : <Navigate to="/" replace />}
        />
        <Route
          path="departments"
          element={isAdmin ? <DepartmentsManagement /> : <Navigate to="/" replace />}
        />
        <Route 
          path="permissions" 
          element={isAdmin ? <PermissionsManagement /> : <Navigate to="/" replace />} 
        />
        <Route 
          path="reports" 
          element={isAdmin ? <Reports /> : <Navigate to="/" replace />} 
        />
        <Route
          path="sla-dashboard"
          element={isAdmin ? <SLADashboard /> : <Navigate to="/" replace />}
        />
        <Route
          path="sla-config"
          element={isAdmin ? <SLAConfiguration /> : <Navigate to="/" replace />}
        />
        <Route
          path="sharepoint-archive"
          element={isAdmin ? <SharePointArchiveConfig /> : <Navigate to="/" replace />}
        />
        <Route 
          path="activity-logs" 
          element={isAdmin ? <UserActivityLogs /> : <Navigate to="/" replace />} 
        />
        <Route 
          path="my-performance" 
          element={isApprover ? <MyPerformance /> : <Navigate to="/" replace />} 
        />
        <Route
          path="approver-performance"
          element={isAdmin ? <ApproverPerformance /> : <Navigate to="/" replace />}
        />
        <Route
          path="tenant-activity"
          element={isAdmin ? <TenantActivity /> : <Navigate to="/" replace />}
        />
        <Route path="scan-verify" element={<ScanVerify />} />
        <Route path="delegations" element={isApprover ? <MyDelegations /> : <Navigate to="/" replace />} />
        <Route path="settings" element={<Settings />} />
        <Route 
          path="vapid-keys" 
          element={isAdmin ? <GenerateVapidKeys /> : <Navigate to="/" replace />} 
        />
        <Route 
          path="qr-poster" 
          element={isAdmin ? <QRCodePoster /> : <Navigate to="/" replace />} 
        />
        <Route 
          path="workflow-builder" 
          element={isAdmin ? <WorkflowBuilder /> : <Navigate to="/" replace />} 
        />
        <Route path="user-manuals" element={<UserManuals />} />
        <Route path="gate-passes" element={<GatePassDashboard />} />
        <Route path="gate-passes/new" element={<NewGatePass />} />
        <Route path="gate-passes/:id" element={<GatePassDetail />} />
        <Route path="gate-passes/approvals" element={<GatePassApprovals />} />
        <Route path="gate-pass-workflows" element={isAdmin ? <GatePassWorkflowConfig /> : <Navigate to="/" replace />} />
        <Route path="deletion-audit-log" element={isAdmin ? <AdminDeletionAuditLog /> : <Navigate to="/" replace />} />
        <Route path="email-log" element={isAdmin ? <EmailDeliveryLog /> : <Navigate to="/" replace />} />
        <Route path="contractors" element={isAdmin ? <ContractorsManagement /> : <Navigate to="/" replace />} />
        <Route path="amendments" element={isApprover ? <PermitAmendments /> : <Navigate to="/" replace />} />
        <Route path="approved-permit-recipients" element={isAdmin ? <ApprovedPermitRecipients /> : <Navigate to="/" replace />} />
        <Route
          path="pending-tenants"
          element={isAdmin ? <PendingApprovals /> : <Navigate to="/" replace />}
        />
        <Route
          path="approver-audit"
          element={isAdmin ? <ApproverAudit /> : <Navigate to="/" replace />}
        />
      </Routes>
    </AppLayout>
  );
};

export default Index;
