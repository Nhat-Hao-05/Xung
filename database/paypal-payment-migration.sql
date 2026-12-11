USE [XUNGStore];
GO

IF OBJECT_ID(N'dbo.Orders', N'U') IS NULL
BEGIN
    THROW 50001, 'dbo.Orders does not exist in XUNGStore.', 1;
END;
GO

IF NOT EXISTS (
    SELECT 1
    FROM sys.check_constraints
    WHERE parent_object_id = OBJECT_ID(N'dbo.Orders')
      AND name = N'CK_Orders_PaymentMethod'
      AND definition LIKE N'%paypal%'
)
BEGIN
    IF OBJECT_ID(N'dbo.CK_Orders_PaymentMethod', N'C') IS NOT NULL
    BEGIN
        ALTER TABLE dbo.Orders DROP CONSTRAINT CK_Orders_PaymentMethod;
    END;

    ALTER TABLE dbo.Orders ADD CONSTRAINT CK_Orders_PaymentMethod
        CHECK (PaymentMethod IN (N'cod', N'bank_transfer', N'online', N'paypal'));
END;
GO
