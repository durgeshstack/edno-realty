import { EmployeesListPage } from '@/features/employees/components/employees-list-page';

export default function CityAdminSalesTeamPage() {
  return (
    <EmployeesListPage
      initialRoleFilter="sales_executive"
      pageTitle="Sales Team"
      pageDescription="Manage Sales Managers and Sales Executives in your city."
      defaultAddRole="sales_executive"
    />
  );
}
