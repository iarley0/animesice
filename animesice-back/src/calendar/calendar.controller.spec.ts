import type { AuthenticatedRequest } from '@/common/interfaces/request.interface';
import { CalendarController } from './calendar.controller';
import type { CalendarService } from './calendar.service';

describe('CalendarController', () => {
  it('delegates getMyCalendar with optional timezone override', async () => {
    const svc = {
      getMyCalendar: jest.fn().mockResolvedValue({ timezone: 'UTC', total: 0 }),
    } as unknown as CalendarService;
    const ctrl = new CalendarController(svc);
    const req = { user: { id: 'u1' } } as AuthenticatedRequest;

    const res = await ctrl.getMyCalendar(req, 'UTC');
    expect(res).toEqual({ timezone: 'UTC', total: 0 });
    expect(svc.getMyCalendar).toHaveBeenCalledWith('u1', 'UTC');
  });
});
