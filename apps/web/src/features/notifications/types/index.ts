export interface Notification {
    id: string;
    userId: string;
    type: string;
    title: string;
    message: string;
    read: boolean;
    createdAt: string;
}

export interface NotificationFilters {
    unread?: boolean;
}
