import PageHeader from '../components/PageHeader';
import QaCalendarGrid from '../components/QaCalendarGrid';

// التقويم is a section page like القراء and الأحاديث: the same header, the same shell, and the
// browser's own back button takes the reader back to where they came from.
export default function CalendarPage() {
  return (
    <div className="layout">
      <PageHeader title={'التقويم'} extra={[]} />
      <main className="content">
        <QaCalendarGrid />
      </main>
    </div>
  );
}
